import "server-only";

import semver from "semver";

import type { ClientVersionInfoDto } from "@/contracts";
import {
  CLIENT_VERSION_HEADER,
  clientUpdateRequiredPayload,
  evaluateClientVersion,
  parseClientVersionPolicy,
  sameClientVersion,
  type ClientVersionPolicySnapshot,
} from "@/domain/client-version";
import { PublicationStatus } from "@/generated/prisma/client";

import { getDatabase } from "./db";
import { HttpProblem } from "./http";

export interface ClientPolicyDto {
  supported: boolean;
  updateRequired: boolean;
  minimumVersion: string;
  latestVersion: string;
  downloadUrl: string | null;
  message: string | null;
}

function policyUnavailable(): HttpProblem {
  return new HttpProblem(
    503,
    "Client policy unavailable",
    "AVLpilot version policy is temporarily unavailable.",
    undefined,
    { "Retry-After": "30" },
    { code: "CLIENT_POLICY_UNAVAILABLE" },
  );
}

interface StoredClientVersionPolicy extends ClientVersionPolicySnapshot {
  message: string | null;
}

export type ClientProduct = "AVLPILOT" | "AVLXPILOT";

export function clientPolicyId(product: ClientProduct): string {
  return product === "AVLXPILOT" ? "avlxpilot-test" : "avlpilot-stable";
}

export async function loadClientVersionPolicy(
  product: ClientProduct = "AVLPILOT",
): Promise<StoredClientVersionPolicy> {
  const record = await getDatabase().clientPolicy.findUnique({
    where: { id: clientPolicyId(product) },
  });
  const policy = record ? parseClientVersionPolicy(record) : null;
  if (!policy) throw policyUnavailable();
  return { ...policy, message: record?.message ?? null };
}

function invalidClientVersion(): HttpProblem {
  return new HttpProblem(
    400,
    "Invalid client version",
    "AVLpilot must send a valid semantic version.",
    { clientVersion: ["Use a semantic version such as 1.1.0."] },
    undefined,
    { code: "INVALID_CLIENT_VERSION" },
  );
}

function updateRequired(policy: ClientVersionPolicySnapshot): HttpProblem {
  return new HttpProblem(
    426,
    "AVLpilot update required",
    "Install a supported AVLpilot version before connecting.",
    undefined,
    undefined,
    clientUpdateRequiredPayload(policy),
  );
}

function versionMismatch(): HttpProblem {
  return new HttpProblem(
    400,
    "Client version mismatch",
    "The AVLpilot version header and request body must match.",
    { clientVersion: ["Send the same semantic version in both locations."] },
    undefined,
    { code: "CLIENT_VERSION_MISMATCH" },
  );
}

function requireEvaluation(
  value: string | null | undefined,
  policy: ClientVersionPolicySnapshot,
  rejectMissing: boolean,
): string | null {
  const result = evaluateClientVersion(value, policy, rejectMissing);
  if (result.accepted) return result.version;
  if (result.reason === "invalid") throw invalidClientVersion();
  throw updateRequired(policy);
}

export async function requireAvlPilotHttpClient(
  request: Request,
  bodyVersion?: string,
  product: ClientProduct = "AVLPILOT",
): Promise<ClientVersionPolicySnapshot> {
  const policy = await loadClientVersionPolicy(product);
  const headerVersion = requireEvaluation(
    request.headers.get(CLIENT_VERSION_HEADER),
    policy,
    process.env.NODE_ENV === "production",
  );
  if (bodyVersion !== undefined) {
    requireEvaluation(bodyVersion, policy, true);
    if (headerVersion && !sameClientVersion(headerVersion, bodyVersion)) {
      throw versionMismatch();
    }
  }
  return policy;
}

export function validateRefreshClientVersions(
  headerVersion?: string | null,
  bodyVersion?: string,
): void {
  const normalizedHeader = headerVersion?.trim() || null;
  const normalizedBody = bodyVersion?.trim() || null;
  if (normalizedHeader && !semver.valid(normalizedHeader)) {
    throw invalidClientVersion();
  }
  if (normalizedBody && !semver.valid(normalizedBody)) {
    throw invalidClientVersion();
  }
  if (
    normalizedHeader &&
    normalizedBody &&
    !sameClientVersion(normalizedHeader, normalizedBody)
  ) {
    throw versionMismatch();
  }
}

export async function requireAvlPilotRefreshClient(
  request: Request,
  bodyVersion?: string,
  product: ClientProduct = "AVLPILOT",
): Promise<ClientVersionPolicySnapshot> {
  // AVLxPilot performs its VeloPack update check even when refresh is rejected.
  // Enforce its minimum before rotating a refresh token so an older build cannot
  // consume a valid token and then be terminated during the update hand-off.
  if (product === "AVLXPILOT") {
    return requireAvlPilotHttpClient(request, bodyVersion, product);
  }
  const policy = await loadClientVersionPolicy(product);
  validateRefreshClientVersions(
    request.headers.get(CLIENT_VERSION_HEADER),
    bodyVersion,
  );
  return policy;
}

function readReleaseNotes(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is string => typeof item === "string" && item.length <= 500,
  );
}

export async function readPublicClientVersion(): Promise<ClientVersionInfoDto> {
  const policy = await loadClientVersionPolicy();
  const release = await getDatabase().clientRelease.findFirst({
    where: {
      version: policy.latestVersion,
      status: PublicationStatus.PUBLISHED,
      publishedAt: { lte: new Date() },
    },
    select: { changelog: true },
  });
  return {
    latestVersion: policy.latestVersion,
    minimumVersion: policy.minimumVersion,
    mandatory: semver.eq(policy.minimumVersion, policy.latestVersion),
    downloadUrl: policy.downloadUrl,
    releaseNotes: readReleaseNotes(release?.changelog),
  };
}

export async function readClientPolicy(
  clientVersion: string,
  product: ClientProduct = "AVLPILOT",
): Promise<ClientPolicyDto> {
  const policy = await loadClientVersionPolicy(product);
  const result = evaluateClientVersion(clientVersion, policy, true);
  if (
    !result.accepted &&
    (result.reason === "invalid" || result.reason === "missing")
  ) {
    throw invalidClientVersion();
  }
  const supported = result.accepted;
  return {
    supported,
    updateRequired: !supported,
    minimumVersion: policy.minimumVersion,
    latestVersion: policy.latestVersion,
    downloadUrl: policy.downloadUrl,
    message: policy.message,
  };
}

export async function requireSupportedClient(
  clientVersion: string,
  product: ClientProduct = "AVLPILOT",
): Promise<ClientPolicyDto> {
  const policy = await readClientPolicy(clientVersion, product);
  if (!policy.supported) {
    throw new HttpProblem(
      426,
      "AVLpilot update required",
      policy.message ??
        "Install a supported AVLpilot version before connecting.",
      undefined,
      undefined,
      {
        code: "CLIENT_UPDATE_REQUIRED",
        minimumVersion: policy.minimumVersion,
        latestVersion: policy.latestVersion,
        downloadUrl: policy.downloadUrl,
      },
    );
  }
  return policy;
}
