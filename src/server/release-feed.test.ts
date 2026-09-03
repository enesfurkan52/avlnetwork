import { describe, expect, it, vi } from "vitest";

import { HttpProblem } from "./http";
import {
  validateProductionArtifactSet,
  verifyReleaseFeed,
  type ProductionReleaseArtifact,
} from "./release-feed";

const version = "1.2.0";
const installerUrl = `https://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-${version}.exe`;
const checksum = Buffer.alloc(64, 7).toString("base64");

describe("verifyReleaseFeed", () => {
  it("accepts matching metadata and installer headers", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(metadataResponse())
      .mockResolvedValueOnce(installerResponse());

    await expect(
      verifyReleaseFeed({ version, downloadUrl: installerUrl }, fetcher),
    ).resolves.toMatchObject({ installerUrl, size: 1024, checksum });
    expect(fetcher.mock.calls[1]?.[1]?.method).toBe("HEAD");
  });

  it("rejects a metadata version or installer mismatch", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(metadataResponse({ version: "1.2.1" }));
    await expectProblem(fetcher, 409, "RELEASE_FEED_MISMATCH");
  });

  it("rejects an installer size mismatch", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(metadataResponse())
      .mockResolvedValueOnce(installerResponse(2048));
    await expectProblem(fetcher, 409, "RELEASE_FEED_MISMATCH");
  });

  it("fails closed when the feed is unavailable", async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new Error("DNS"));
    await expectProblem(fetcher, 503, "RELEASE_FEED_UNAVAILABLE");
  });

  it("accepts a matching Velopack release index and artifacts", async () => {
    const veloVersion = "1.2.5";
    const veloInstaller = `https://downloads-test.aviation-lounge.com/avlpilot/velopack/AVLpilot-Velopack-Setup-${veloVersion}.exe`;
    const packageName = `com.aviation-lounge.avlpilot-${veloVersion}-full.nupkg`;
    const packageChecksum = "A".repeat(64);
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            Assets: [
              {
                PackageId: "com.aviation-lounge.avlpilot",
                Version: veloVersion,
                Type: "Full",
                FileName: packageName,
                SHA256: packageChecksum,
                Size: 2048,
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(installerResponse(4096))
      .mockResolvedValueOnce(installerResponse(2048));

    await expect(
      verifyReleaseFeed(
        { version: veloVersion, downloadUrl: veloInstaller },
        fetcher,
      ),
    ).resolves.toMatchObject({
      installerUrl: veloInstaller,
      size: 4096,
      checksum: packageChecksum,
    });
  });

  it("accepts bounded Velopack history larger than legacy metadata", async () => {
    const veloVersion = "1.4.3";
    const veloInstaller = `https://downloads-test.aviation-lounge.com/avlpilot/velopack/AVLpilot-Velopack-Setup-${veloVersion}.exe`;
    const packageName = `com.aviation-lounge.avlpilot-${veloVersion}-full.nupkg`;
    const packageChecksum = "B".repeat(64);
    const metadata = JSON.stringify({
      Assets: [
        {
          PackageId: "com.aviation-lounge.avlpilot",
          Version: veloVersion,
          Type: "Full",
          FileName: packageName,
          SHA256: packageChecksum,
          Size: 2048,
          NotesHTML: "x".repeat(70 * 1024),
        },
      ],
    });
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(metadata, {
          status: 200,
          headers: { "Content-Length": String(Buffer.byteLength(metadata)) },
        }),
      )
      .mockResolvedValueOnce(installerResponse(4096))
      .mockResolvedValueOnce(installerResponse(2048));

    await expect(
      verifyReleaseFeed(
        { version: veloVersion, downloadUrl: veloInstaller },
        fetcher,
      ),
    ).resolves.toMatchObject({
      installerUrl: veloInstaller,
      size: 4096,
      checksum: packageChecksum,
    });
  });
});

describe("production release artifact validation", () => {
  it("requires the complete unique Windows and Linux x64 set", () => {
    const artifacts = productionArtifacts();
    expect(() => validateProductionArtifactSet(artifacts)).not.toThrow();
    expect(() => validateProductionArtifactSet(artifacts.slice(1))).toThrow(
      HttpProblem,
    );
    expect(() =>
      validateProductionArtifactSet([...artifacts, artifacts[0]!]),
    ).toThrow(HttpProblem);
  });

  it("rejects an unapproved host or mismatched Linux signature URL", () => {
    const artifacts = productionArtifacts();
    expect(() =>
      validateProductionArtifactSet([
        { ...artifacts[0]!, url: "https://example.com/AVLpilot.exe" },
        ...artifacts.slice(1),
      ]),
    ).toThrow(HttpProblem);
    expect(() =>
      validateProductionArtifactSet(
        artifacts.map((artifact) =>
          artifact.packageType === "deb"
            ? { ...artifact, signatureUrl: `${artifact.url}.bad` }
            : artifact,
        ),
      ),
    ).toThrow(HttpProblem);
  });
});

function productionArtifacts(): ProductionReleaseArtifact[] {
  const definitions = [
    ["windows", "windowsInstaller", "AVLpilot-Velopack-Setup-1.5.1.exe"],
    ["linux", "appImage", "AVLpilot-1.5.1-linux-x64.AppImage"],
    ["linux", "deb", "avlpilot_1.5.1_amd64.deb"],
    ["linux", "rpm", "avlpilot-1.5.1-1.x86_64.rpm"],
    ["linux", "pacman", "avlpilot-1.5.1-1-x86_64.pkg.tar.zst"],
    ["linux", "aurSource", "avlpilot-1.5.1-linux-x64.tar.zst"],
    ["linux", "simBridge", "AVLpilot-SimBridge-1.5.1-win-x64.tar.zst"],
  ] as const;
  return definitions.map(([platform, packageType, fileName]) => {
    const url = `https://downloads.aviation-lounge.com/avlpilot/releases/1.5.1/${fileName}`;
    return {
      platform,
      architecture: "x64",
      packageType,
      url,
      fileName,
      sizeBytes: BigInt(1024),
      sha256: "a".repeat(64),
      signatureUrl: platform === "linux" ? `${url}.asc` : null,
      repositoryUrl:
        platform === "linux"
          ? "https://downloads.aviation-lounge.com/avlpilot/linux/"
          : null,
    };
  });
}

function metadataResponse(overrides: { version?: string } = {}) {
  const metadataVersion = overrides.version ?? version;
  const name = `AVLpilot-Setup-${metadataVersion}.exe`;
  return new Response(
    `version: ${metadataVersion}\nfiles:\n  - url: ${name}\n    sha512: ${checksum}\n    size: 1024\npath: ${name}\nsha512: ${checksum}\n`,
    { status: 200 },
  );
}

function installerResponse(size = 1024) {
  return new Response(null, {
    status: 200,
    headers: { "Content-Length": String(size) },
  });
}

async function expectProblem(
  fetcher: typeof fetch,
  status: number,
  code: string,
) {
  try {
    await verifyReleaseFeed({ version, downloadUrl: installerUrl }, fetcher);
    expect.fail("Expected release verification to fail.");
  } catch (error) {
    expect(error).toBeInstanceOf(HttpProblem);
    expect((error as HttpProblem).status).toBe(status);
    expect((error as HttpProblem).extensions?.code).toBe(code);
  }
}
