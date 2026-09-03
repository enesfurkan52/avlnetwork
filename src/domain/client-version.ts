import semver from "semver";

import { parseOfficialInstallerUrl } from "./download-release";

export const CLIENT_VERSION_HEADER = "X-AVL-Client-Version";

export interface ClientVersionPolicySnapshot {
  minimumVersion: string;
  latestVersion: string;
  downloadUrl: string;
}

export type ClientVersionEvaluation =
  | { accepted: true; version: string | null }
  | {
      accepted: false;
      reason: "invalid" | "missing" | "outdated";
      version: string | null;
    };

export function parseClientVersionPolicy(
  value: Readonly<{
    minimumVersion: string;
    latestVersion: string;
    downloadUrl: string | null;
  }>,
): ClientVersionPolicySnapshot | null {
  const minimumVersion = semver.valid(value.minimumVersion);
  const latestVersion = semver.valid(value.latestVersion);
  if (
    !minimumVersion ||
    !latestVersion ||
    semver.gt(minimumVersion, latestVersion) ||
    !value.downloadUrl
  )
    return null;

  const installer = parseOfficialInstallerUrl(value.downloadUrl, latestVersion);
  if (!installer) return null;

  return {
    minimumVersion,
    latestVersion,
    downloadUrl: installer.downloadUrl,
  };
}

export function evaluateClientVersion(
  rawVersion: string | null | undefined,
  policy: ClientVersionPolicySnapshot,
  rejectMissing: boolean,
): ClientVersionEvaluation {
  const candidate = rawVersion?.trim();
  if (!candidate) {
    return rejectMissing
      ? { accepted: false, reason: "missing", version: null }
      : { accepted: true, version: null };
  }
  const version = semver.valid(candidate);
  if (!version) return { accepted: false, reason: "invalid", version: null };
  if (semver.lt(version, policy.minimumVersion)) {
    return { accepted: false, reason: "outdated", version };
  }
  return { accepted: true, version };
}

export function sameClientVersion(left: string, right: string): boolean {
  const leftVersion = semver.valid(left.trim());
  const rightVersion = semver.valid(right.trim());
  return Boolean(
    leftVersion && rightVersion && semver.eq(leftVersion, rightVersion),
  );
}

export function clientUpdateRequiredPayload(
  policy: ClientVersionPolicySnapshot,
) {
  return {
    code: "CLIENT_UPDATE_REQUIRED" as const,
    minimumVersion: policy.minimumVersion,
    latestVersion: policy.latestVersion,
    downloadUrl: policy.downloadUrl,
  };
}
