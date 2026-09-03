import semver from "semver";

import { parseClientVersionPolicy } from "../src/domain/client-version";
import { AuditOutcome } from "../src/generated/prisma/client";
import { createScriptDatabase } from "./database";

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function setClientPolicy(): Promise<void> {
  const latestVersion = argument("--latest");
  const minimumVersion = argument("--minimum");
  const downloadUrl = argument("--download-url");
  const confirmation = argument("--confirm");
  if (
    !latestVersion ||
    !minimumVersion ||
    !downloadUrl ||
    confirmation !== "SET_AVLPILOT_POLICY"
  ) {
    throw new Error(
      "Usage: set-client-policy --latest 1.1.0 --minimum 1.1.0 --download-url https://downloads.example/ --confirm SET_AVLPILOT_POLICY",
    );
  }
  const policy = parseClientVersionPolicy({
    latestVersion,
    minimumVersion,
    downloadUrl,
  });
  if (!policy) {
    throw new Error(
      "The policy requires valid SemVer values, minimum <= latest, and an HTTPS download URL.",
    );
  }

  const database = createScriptDatabase();
  try {
    const changed = await database.$transaction(async (transaction) => {
      const current = await transaction.clientPolicy.findUnique({
        where: { id: "avlpilot-stable" },
      });
      if (
        current &&
        semver.valid(current.latestVersion) &&
        semver.valid(current.minimumVersion) &&
        semver.eq(current.latestVersion, policy.latestVersion) &&
        semver.eq(current.minimumVersion, policy.minimumVersion) &&
        current.downloadUrl === policy.downloadUrl
      ) {
        return false;
      }
      await transaction.clientPolicy.upsert({
        where: { id: "avlpilot-stable" },
        create: {
          id: "avlpilot-stable",
          latestVersion: policy.latestVersion,
          minimumVersion: policy.minimumVersion,
          downloadUrl: policy.downloadUrl,
        },
        update: {
          latestVersion: policy.latestVersion,
          minimumVersion: policy.minimumVersion,
          downloadUrl: policy.downloadUrl,
        },
      });
      await transaction.auditLog.create({
        data: {
          event: "CLIENT_POLICY_UPDATED",
          outcome: AuditOutcome.SUCCESS,
          metadata: {
            confirmation: "SET_AVLPILOT_POLICY",
            latestVersion: policy.latestVersion,
            minimumVersion: policy.minimumVersion,
            downloadUrl: policy.downloadUrl,
          },
        },
      });
      return true;
    });
    console.log(
      changed
        ? `AVLpilot policy updated to ${policy.latestVersion}.`
        : `AVLpilot policy already matches ${policy.latestVersion}; no change made.`,
    );
  } finally {
    await database.$disconnect();
  }
}

setClientPolicy().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
