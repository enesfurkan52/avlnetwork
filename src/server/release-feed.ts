import "server-only";

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, open, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { parse } from "yaml";
import { z } from "zod";

import { parseOfficialInstallerUrl } from "@/domain/download-release";

import { HttpProblem } from "./http";

const MAX_METADATA_BYTES = 64 * 1024;
const MAX_VELOPACK_METADATA_BYTES = 256 * 1024;
const FETCH_TIMEOUT_MS = 8_000;
const sha512 = /^[A-Za-z0-9+/]{86}==$/;
const sha256 = /^[A-Fa-f0-9]{64}$/;
const runFile = promisify(execFile);
const LINUX_KEY_URL =
  "https://downloads.aviation-lounge.com/keys/avlpilot-linux.gpg";
const MAX_ARTIFACT_BYTES = 2 * 1024 * 1024 * 1024;
const MAX_SIGNATURE_BYTES = 256 * 1024;
const MAX_KEY_BYTES = 1024 * 1024;
const ARTIFACT_TIMEOUT_MS = 10 * 60 * 1000;

const metadataSchema = z.object({
  version: z.string(),
  files: z
    .array(
      z.object({
        url: z.string(),
        sha512: z.string().regex(sha512),
        size: z.number().int().positive(),
      }),
    )
    .length(1),
  path: z.string(),
  sha512: z.string().regex(sha512),
});
const velopackMetadataSchema = z.object({
  Assets: z.array(
    z.object({
      PackageId: z.literal("com.aviation-lounge.avlpilot"),
      Version: z.string(),
      Type: z.enum(["Full", "Delta"]),
      FileName: z.string(),
      SHA256: z.string().regex(sha256),
      Size: z.number().int().positive(),
    }),
  ),
});

export interface ReleaseFeedCandidate {
  version: string;
  downloadUrl: string | null;
}

export interface VerifiedReleaseFeed {
  metadataUrl: string;
  installerUrl: string;
  size: number;
  checksum: string;
}

export interface ProductionReleaseArtifact {
  platform: string;
  architecture: string;
  packageType: string;
  url: string;
  fileName: string;
  sizeBytes: bigint | null;
  sha256: string | null;
  signatureUrl: string | null;
  repositoryUrl: string | null;
}

const requiredProductionArtifacts = [
  "windows:x64:windowsInstaller",
  "linux:x64:appImage",
  "linux:x64:deb",
  "linux:x64:rpm",
  "linux:x64:pacman",
  "linux:x64:aurSource",
  "linux:x64:simBridge",
] as const;

export function validateProductionArtifactSet(
  artifacts: readonly ProductionReleaseArtifact[],
): void {
  const keys = artifacts.map(
    (artifact) =>
      `${artifact.platform}:${artifact.architecture}:${artifact.packageType}`,
  );
  if (
    new Set(keys).size !== keys.length ||
    requiredProductionArtifacts.some((key) => !keys.includes(key))
  )
    throw feedMismatch(
      "Production requires the complete unique Windows and Linux x64 artifact set.",
    );

  for (const artifact of artifacts) {
    let url: URL;
    try {
      url = new URL(artifact.url);
    } catch {
      throw feedMismatch("A release artifact URL is malformed.");
    }
    if (
      url.protocol !== "https:" ||
      url.hostname !== "downloads.aviation-lounge.com" ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !url.pathname.startsWith("/avlpilot/") ||
      decodeURIComponent(url.pathname.split("/").at(-1) ?? "") !==
        artifact.fileName ||
      artifact.sizeBytes === null ||
      artifact.sizeBytes <= BigInt(0) ||
      artifact.sizeBytes > BigInt(MAX_ARTIFACT_BYTES) ||
      !artifact.sha256 ||
      !sha256.test(artifact.sha256) ||
      (artifact.platform === "linux" &&
        artifact.signatureUrl !== `${artifact.url}.asc`)
    )
      throw feedMismatch("A production artifact is incomplete or unapproved.");
  }
}

export async function verifyProductionArtifactSet(
  artifacts: readonly ProductionReleaseArtifact[],
  verifiedWindowsFeed: VerifiedReleaseFeed,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  validateProductionArtifactSet(artifacts);
  const windows = artifacts.find(
    (artifact) => artifact.packageType === "windowsInstaller",
  )!;
  if (
    windows.url !== verifiedWindowsFeed.installerUrl ||
    windows.sizeBytes !== BigInt(verifiedWindowsFeed.size) ||
    (sha256.test(verifiedWindowsFeed.checksum) &&
      windows.sha256?.toLowerCase() !==
        verifiedWindowsFeed.checksum.toLowerCase())
  )
    throw feedMismatch(
      "The Windows artifact does not match its signed update feed.",
    );

  const directory = await mkdtemp(join(tmpdir(), "avlpilot-release-"));
  try {
    const keyPath = join(directory, "avlpilot-linux.gpg");
    await downloadVerifiedFile(fetcher, LINUX_KEY_URL, keyPath, MAX_KEY_BYTES);
    for (const [index, artifact] of artifacts.entries()) {
      const artifactPath = join(directory, `artifact-${index}`);
      const result = await downloadVerifiedFile(
        fetcher,
        artifact.url,
        artifactPath,
        Number(artifact.sizeBytes),
      );
      if (
        result.size !== Number(artifact.sizeBytes) ||
        result.sha256 !== artifact.sha256!.toLowerCase()
      )
        throw feedMismatch(
          `Artifact hash or size mismatch: ${artifact.fileName}.`,
        );
      if (artifact.platform === "linux") {
        const signaturePath = join(directory, `artifact-${index}.asc`);
        await downloadVerifiedFile(
          fetcher,
          artifact.signatureUrl!,
          signaturePath,
          MAX_SIGNATURE_BYTES,
        );
        try {
          await runFile(
            "gpgv",
            ["--keyring", keyPath, signaturePath, artifactPath],
            {
              timeout: 30_000,
              maxBuffer: 256 * 1024,
              env: {
                PATH: process.env.PATH ?? "/usr/bin:/bin",
                NODE_ENV: process.env.NODE_ENV ?? "production",
              },
            },
          );
        } catch {
          throw feedMismatch(
            `Artifact signature verification failed: ${artifact.fileName}.`,
          );
        }
      }
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function downloadVerifiedFile(
  fetcher: typeof fetch,
  url: string,
  destination: string,
  maximumBytes: number,
): Promise<{ size: number; sha256: string }> {
  let response: Response;
  try {
    response = await fetcher(url, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(ARTIFACT_TIMEOUT_MS),
    });
  } catch {
    throw feedUnavailable("A release artifact could not be downloaded.");
  }
  if (response.status >= 300 && response.status < 400)
    throw feedMismatch("Release artifact redirects are not permitted.");
  if (!response.ok || !response.body)
    throw feedUnavailable(
      `A release artifact returned HTTP ${response.status}.`,
    );

  const declaredLength = Number(response.headers.get("content-length"));
  if (
    !Number.isSafeInteger(declaredLength) ||
    declaredLength <= 0 ||
    declaredLength > maximumBytes
  )
    throw feedMismatch("A release artifact has an invalid Content-Length.");

  const handle = await open(destination, "wx", 0o600);
  const hash = createHash("sha256");
  let size = 0;
  try {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximumBytes || size > declaredLength)
        throw feedMismatch("A release artifact exceeded its declared size.");
      hash.update(value);
      await handle.write(value);
    }
  } finally {
    await handle.close();
  }
  if (size !== declaredLength)
    throw feedMismatch("A release artifact was truncated.");
  return { size, sha256: hash.digest("hex") };
}

export async function verifyReleaseFeed(
  candidate: ReleaseFeedCandidate,
  fetcher: typeof fetch = fetch,
): Promise<VerifiedReleaseFeed> {
  const official = parseOfficialInstallerUrl(
    candidate.downloadUrl,
    candidate.version,
  );
  if (!official) throw feedMismatch("The installer URL is not approved.");
  if (official.updater === "velopack")
    return verifyVelopackRelease(official, candidate.version, fetcher);

  const metadataUrl = new URL("latest.yml", official.downloadUrl);
  const metadataResponse = await safeFetch(fetcher, metadataUrl, "GET");
  if (!metadataResponse.ok)
    throw feedUnavailable(
      `latest.yml returned HTTP ${metadataResponse.status}.`,
    );

  const declaredLength = Number(
    metadataResponse.headers.get("content-length") ?? 0,
  );
  if (declaredLength > MAX_METADATA_BYTES)
    throw feedMismatch("latest.yml exceeds the maximum permitted size.");

  const metadataText = await metadataResponse.text();
  if (new TextEncoder().encode(metadataText).byteLength > MAX_METADATA_BYTES)
    throw feedMismatch("latest.yml exceeds the maximum permitted size.");

  let metadata: z.infer<typeof metadataSchema>;
  try {
    metadata = metadataSchema.parse(parse(metadataText));
  } catch {
    throw feedMismatch("latest.yml is malformed or incomplete.");
  }

  const file = metadata.files[0]!;
  const resolvedArtifact = new URL(file.url, metadataUrl);
  const resolvedOfficial = parseOfficialInstallerUrl(
    resolvedArtifact.toString(),
    candidate.version,
  );
  if (
    metadata.version !== candidate.version ||
    metadata.path !== file.url ||
    metadata.sha512 !== file.sha512 ||
    !resolvedOfficial ||
    resolvedOfficial.downloadUrl !== official.downloadUrl
  )
    throw feedMismatch(
      "latest.yml does not match the release version, installer or checksum.",
    );

  const installerResponse = await safeFetch(
    fetcher,
    new URL(official.downloadUrl),
    "HEAD",
  );
  if (!installerResponse.ok)
    throw feedUnavailable(
      `The installer returned HTTP ${installerResponse.status}.`,
    );
  const contentLength = Number(
    installerResponse.headers.get("content-length") ?? Number.NaN,
  );
  if (!Number.isSafeInteger(contentLength) || contentLength !== file.size)
    throw feedMismatch(
      "The installer Content-Length does not match latest.yml.",
    );

  return {
    metadataUrl: metadataUrl.toString(),
    installerUrl: official.downloadUrl,
    size: file.size,
    checksum: file.sha512,
  };
}

async function verifyVelopackRelease(
  official: NonNullable<ReturnType<typeof parseOfficialInstallerUrl>>,
  version: string,
  fetcher: typeof fetch,
): Promise<VerifiedReleaseFeed> {
  const metadataUrl = new URL("releases.win.json", official.downloadUrl);
  const response = await safeFetch(fetcher, metadataUrl, "GET");
  if (!response.ok)
    throw feedUnavailable(
      `releases.win.json returned HTTP ${response.status}.`,
    );

  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_VELOPACK_METADATA_BYTES)
    throw feedMismatch("releases.win.json exceeds the maximum permitted size.");
  const text = await response.text();
  if (new TextEncoder().encode(text).byteLength > MAX_VELOPACK_METADATA_BYTES)
    throw feedMismatch("releases.win.json exceeds the maximum permitted size.");

  let metadata: z.infer<typeof velopackMetadataSchema>;
  try {
    metadata = velopackMetadataSchema.parse(JSON.parse(text));
  } catch {
    throw feedMismatch("releases.win.json is malformed or incomplete.");
  }

  const expectedFileName = `com.aviation-lounge.avlpilot-${version}-full.nupkg`;
  const fullPackage = metadata.Assets.find(
    (asset) =>
      asset.Version === version &&
      asset.Type === "Full" &&
      asset.FileName === expectedFileName,
  );
  if (!fullPackage)
    throw feedMismatch(
      "releases.win.json does not contain the matching full package.",
    );

  const packageUrl = new URL(fullPackage.FileName, metadataUrl);
  if (
    packageUrl.origin !== metadataUrl.origin ||
    !packageUrl.pathname.startsWith("/avlpilot/velopack/")
  )
    throw feedMismatch("The Velopack package URL is not approved.");

  const [installerResponse, packageResponse] = await Promise.all([
    safeFetch(fetcher, new URL(official.downloadUrl), "HEAD"),
    safeFetch(fetcher, packageUrl, "HEAD"),
  ]);
  if (!installerResponse.ok)
    throw feedUnavailable(
      `The installer returned HTTP ${installerResponse.status}.`,
    );
  if (!packageResponse.ok)
    throw feedUnavailable(
      `The Velopack package returned HTTP ${packageResponse.status}.`,
    );

  const installerSize = Number(
    installerResponse.headers.get("content-length") ?? Number.NaN,
  );
  const packageSize = Number(
    packageResponse.headers.get("content-length") ?? Number.NaN,
  );
  if (!Number.isSafeInteger(installerSize) || installerSize <= 0)
    throw feedMismatch("The installer Content-Length is invalid.");
  if (packageSize !== fullPackage.Size)
    throw feedMismatch(
      "The package Content-Length does not match releases.win.json.",
    );

  return {
    metadataUrl: metadataUrl.toString(),
    installerUrl: official.downloadUrl,
    size: installerSize,
    checksum: fullPackage.SHA256,
  };
}

async function safeFetch(
  fetcher: typeof fetch,
  url: URL,
  method: "GET" | "HEAD",
): Promise<Response> {
  try {
    const response = await fetcher(url, {
      method,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers:
        method === "GET" ? { Accept: "application/yaml, text/yaml" } : {},
    });
    if (response.status >= 300 && response.status < 400)
      throw feedMismatch("Update feed redirects are not permitted.");
    return response;
  } catch (error) {
    if (error instanceof HttpProblem) throw error;
    throw feedUnavailable("The approved update feed could not be reached.");
  }
}

function feedMismatch(detail: string): HttpProblem {
  return new HttpProblem(
    409,
    "Release feed mismatch",
    detail,
    undefined,
    undefined,
    {
      code: "RELEASE_FEED_MISMATCH",
    },
  );
}

function feedUnavailable(detail: string): HttpProblem {
  return new HttpProblem(
    503,
    "Release feed unavailable",
    detail,
    undefined,
    {
      "Retry-After": "30",
    },
    {
      code: "RELEASE_FEED_UNAVAILABLE",
    },
  );
}
