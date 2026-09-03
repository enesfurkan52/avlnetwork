import "server-only";

import { createHmac, randomUUID } from "node:crypto";
import net from "node:net";

import {
  AccountStatus,
  RegistrationApplicationStatus,
  RiskSignalFamily,
  RiskSignalType,
  type Prisma,
} from "@/generated/prisma/client";

import { getDatabase } from "./db";
import { getServerEnvironment } from "./env";
import { getServerRedis } from "./redis-client";
import { createOpaqueToken, hashSecret, normalizeEmail } from "./security";
import { HttpProblem } from "./http";

const DAY = 24 * 60 * 60 * 1_000;
const RISK_SIGNAL_LIFETIME_MS = 180 * DAY;
export const ACCOUNT_RISK_POLICY_VERSION = "2026-08-06.v2";

export interface VerifiedRegistrationDevice {
  thumbprint: string;
}

interface CandidateSignal {
  type: RiskSignalType;
  family: RiskSignalFamily;
  value: string;
  points: number;
  confidence: number;
  summary: string;
}

export interface AccountRiskAssessment {
  score: number;
  families: RiskSignalFamily[];
  reviewRequired: boolean;
  monitor: boolean;
  signals: Prisma.RiskSignalCreateManyInput[];
  matches: Array<{
    type: RiskSignalType;
    family: RiskSignalFamily;
    confidence: number;
    summary: string;
    matchedUserId: string | null;
    observedFrom: Date;
    observedTo: Date;
    signalIndex: number;
  }>;
}

export function evaluateAccountRiskDecision(
  score: number,
  families: Iterable<RiskSignalFamily>,
) {
  const distinctFamilies = new Set(families);
  const independentFamilies = new Set(
    [...distinctFamilies].filter(
      (family) => family !== RiskSignalFamily.VELOCITY,
    ),
  );
  // Hold only hard multi-account stacks. Shared PC + similar mail + home IP
  // still opens a LOW monitor case, but the pilot can sign in after verify.
  return {
    monitor: score >= 40,
    reviewRequired: score >= 100 && independentFamilies.size >= 3,
  };
}

function riskDigests(value: string) {
  return getServerEnvironment().accountRiskHmacKeys.map((key) => ({
    keyVersion: key.version,
    digest: createHmac("sha256", key.secret).update(value).digest("hex"),
  }));
}

function currentRiskDigest(value: string) {
  return riskDigests(value)[0]!;
}

function normalizeRealName(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("en-US")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeEmailAlias(value: string): string {
  const email = normalizeEmail(value);
  const separator = email.lastIndexOf("@");
  let local = email.slice(0, separator);
  let domain = email.slice(separator + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") {
    local = local.split("+", 1)[0]!.replaceAll(".", "");
  } else if (
    [
      "outlook.com",
      "hotmail.com",
      "live.com",
      "icloud.com",
      "me.com",
      "proton.me",
      "protonmail.com",
    ].includes(domain)
  ) {
    local = local.split("+", 1)[0]!;
  }
  return `${local}@${domain}`;
}

function ipv6Prefix(value: string): string | null {
  const [left, right = ""] = value.toLowerCase().split("::", 2);
  const leftParts = left ? left.split(":") : [];
  const rightParts = right ? right.split(":") : [];
  const missing = 8 - leftParts.length - rightParts.length;
  if (missing < 0) return null;
  const parts = [
    ...leftParts,
    ...Array.from({ length: missing }, () => "0"),
    ...rightParts,
  ];
  if (parts.length !== 8 || parts.some((part) => !/^[a-f0-9]{1,4}$/.test(part)))
    return null;
  const bytes = Buffer.allocUnsafe(16);
  parts.forEach((part, index) =>
    bytes.writeUInt16BE(Number.parseInt(part, 16), index * 2),
  );
  return `${bytes.subarray(0, 7).toString("hex")}/56`;
}

function networkPrefix(ip: string): string {
  if (net.isIPv4(ip)) return `${ip.split(".").slice(0, 3).join(".")}.0/24`;
  if (net.isIPv6(ip)) return ipv6Prefix(ip) ?? "invalid-ipv6";
  return "unknown";
}

function candidateSignals(input: {
  email: string;
  realName: string;
  ip: string;
  device: VerifiedRegistrationDevice | null;
}): CandidateSignal[] {
  const signals: CandidateSignal[] = [
    {
      type: RiskSignalType.EMAIL_ALIAS,
      family: RiskSignalFamily.IDENTITY,
      value: `email-alias:${normalizeEmailAlias(input.email)}`,
      points: 35,
      confidence: 85,
      summary:
        "A provider-normalized verified email alias overlaps another account.",
    },
    {
      type: RiskSignalType.REAL_NAME,
      family: RiskSignalFamily.IDENTITY,
      value: `real-name:${normalizeRealName(input.realName)}`,
      points: 20,
      confidence: 45,
      summary: "The normalized private account name overlaps another account.",
    },
  ];
  if (net.isIP(input.ip)) {
    signals.push(
      {
        type: RiskSignalType.IP_EXACT,
        family: RiskSignalFamily.NETWORK,
        value: `ip-exact:${input.ip}`,
        points: 10,
        confidence: 30,
        summary:
          "The same network address was recently observed for another account.",
      },
      {
        type: RiskSignalType.IP_PREFIX,
        family: RiskSignalFamily.NETWORK,
        value: `ip-prefix:${networkPrefix(input.ip)}`,
        points: 5,
        confidence: 15,
        summary:
          "The same network prefix was recently observed for another account.",
      },
    );
  }
  if (input.device) {
    signals.push({
      type: RiskSignalType.WEB_DEVICE_KEY,
      family: RiskSignalFamily.DEVICE,
      value: `web-device:${input.device.thumbprint}`,
      points: 25,
      confidence: 90,
      summary:
        "A browser device key is already associated with another account.",
    });
  } else {
    signals.push({
      type: RiskSignalType.DEVICE_UNAVAILABLE,
      family: RiskSignalFamily.DEVICE,
      value: `device-unavailable:${randomUUID()}`,
      points: 5,
      confidence: 10,
      summary: "Browser device cryptography was unavailable.",
    });
  }
  return signals;
}

async function findExistingMatch(signal: CandidateSignal, now: Date) {
  if (signal.type === RiskSignalType.DEVICE_UNAVAILABLE) return null;
  const digests = riskDigests(signal.value).map(({ digest }) => digest);
  return getDatabase().riskSignal.findFirst({
    where: {
      type: signal.type,
      digest: { in: digests },
      expiresAt: { gt: now },
      ...(signal.type === RiskSignalType.IP_EXACT
        ? { lastSeenAt: { gte: new Date(now.getTime() - 30 * DAY) } }
        : {}),
      OR: [
        { user: { status: AccountStatus.ACTIVE, deletedAt: null } },
        {
          application: {
            status: {
              in: [
                RegistrationApplicationStatus.PENDING_VERIFICATION,
                RegistrationApplicationStatus.REVIEW_REQUIRED,
                RegistrationApplicationStatus.ACTIVE,
              ],
            },
            expiresAt: { gt: now },
          },
        },
      ],
    },
    select: {
      userId: true,
      firstSeenAt: true,
      lastSeenAt: true,
    },
    orderBy: { lastSeenAt: "desc" },
  });
}

async function burstCount(signal: CandidateSignal, since: Date) {
  const digests = riskDigests(signal.value).map(({ digest }) => digest);
  return getDatabase().riskSignal.count({
    where: {
      type: signal.type,
      digest: { in: digests },
      applicationId: { not: null },
      createdAt: { gte: since },
    },
  });
}

export async function assessRegistrationRisk(input: {
  applicationId: string;
  email: string;
  realName: string;
  ip: string;
  device: VerifiedRegistrationDevice | null;
}): Promise<AccountRiskAssessment> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + RISK_SIGNAL_LIFETIME_MS);
  const candidates = candidateSignals(input);
  const existingMatches = await Promise.all(
    candidates.map((signal) => findExistingMatch(signal, now)),
  );
  const storedSignals: Prisma.RiskSignalCreateManyInput[] = candidates.map(
    (signal) => {
      const digest = currentRiskDigest(signal.value);
      return {
        applicationId: input.applicationId,
        type: signal.type,
        family: signal.family,
        digest: digest.digest,
        keyVersion: digest.keyVersion,
        points: signal.points,
        confidence: signal.confidence,
        expiresAt,
      };
    },
  );
  const matches: AccountRiskAssessment["matches"] = [];
  let score = input.device ? 0 : 5;
  const families = new Set<RiskSignalFamily>();
  existingMatches.forEach((match, index) => {
    if (!match) return;
    const signal = candidates[index]!;
    score += signal.points;
    families.add(signal.family);
    matches.push({
      type: signal.type,
      family: signal.family,
      confidence: signal.confidence,
      summary: signal.summary,
      matchedUserId: match.userId,
      observedFrom: match.firstSeenAt,
      observedTo: match.lastSeenAt,
      signalIndex: index,
    });
  });

  const hourAgo = new Date(now.getTime() - 60 * 60 * 1_000);
  const deviceSignal = input.device
    ? candidates.find((signal) => signal.type === RiskSignalType.WEB_DEVICE_KEY)
    : undefined;
  const ipSignal = candidates.find(
    (signal) => signal.type === RiskSignalType.IP_EXACT,
  );
  const [deviceBurst, ipBurst] = await Promise.all([
    deviceSignal ? burstCount(deviceSignal, hourAgo) : Promise.resolve(0),
    ipSignal ? burstCount(ipSignal, hourAgo) : Promise.resolve(0),
  ]);
  // Second registration on the same device within an hour is common (typo /
  // resend). Hold velocity only from the third application onward.
  if (deviceSignal && deviceBurst >= 2) {
    const digest = currentRiskDigest(`device-burst:${deviceSignal.value}`);
    storedSignals.push({
      applicationId: input.applicationId,
      type: RiskSignalType.DEVICE_BURST,
      family: RiskSignalFamily.VELOCITY,
      digest: digest.digest,
      keyVersion: digest.keyVersion,
      points: 20,
      confidence: 70,
      expiresAt,
    });
    score += 20;
    families.add(RiskSignalFamily.VELOCITY);
  }
  if (ipSignal && ipBurst >= 4) {
    const digest = currentRiskDigest(`ip-burst:${ipSignal.value}`);
    storedSignals.push({
      applicationId: input.applicationId,
      type: RiskSignalType.IP_BURST,
      family: RiskSignalFamily.VELOCITY,
      digest: digest.digest,
      keyVersion: digest.keyVersion,
      points: 10,
      confidence: 40,
      expiresAt,
    });
    score += 10;
    families.add(RiskSignalFamily.VELOCITY);
  }

  const decision = evaluateAccountRiskDecision(score, families);
  return {
    score,
    families: [...families],
    reviewRequired: decision.reviewRequired,
    monitor: decision.monitor,
    signals: storedSignals,
    matches,
  };
}

const RELEASE_RISK_LOCK_SCRIPT = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
`;

export async function acquireRegistrationRiskLock(input: {
  ip: string;
  device: VerifiedRegistrationDevice | null;
}) {
  const values = [
    ...(net.isIP(input.ip) ? [`network:${input.ip}`] : []),
    ...(input.device ? [`device:${input.device.thumbprint}`] : []),
  ];
  const keys = values
    .map(
      (value) =>
        `avl:registration-risk-lock:v1:${currentRiskDigest(value).digest}`,
    )
    .sort();
  if (!keys.length) return async () => undefined;
  const token = createOpaqueToken();
  let redis: Awaited<ReturnType<typeof getServerRedis>> | undefined;
  const acquired: string[] = [];
  try {
    redis = await getServerRedis();
    for (const key of keys) {
      const result = await redis.set(key, token, { NX: true, PX: 30_000 });
      if (result !== "OK")
        throw new HttpProblem(
          409,
          "Registration check in progress",
          "Wait a moment and submit the registration again.",
          undefined,
          { "Retry-After": "2" },
        );
      acquired.push(key);
    }
  } catch (error) {
    if (redis) {
      const cleanupRedis = redis;
      await Promise.allSettled(
        acquired.map((key) =>
          cleanupRedis.eval(RELEASE_RISK_LOCK_SCRIPT, {
            keys: [key],
            arguments: [token],
          }),
        ),
      );
    }
    if (error instanceof HttpProblem) throw error;
    throw new HttpProblem(
      503,
      "Security service unavailable",
      "Registration cannot be safely evaluated right now.",
      undefined,
      { "Retry-After": "30" },
    );
  }
  const lockedRedis = redis;
  return async () => {
    await Promise.allSettled(
      acquired.map((key) =>
        lockedRedis.eval(RELEASE_RISK_LOCK_SCRIPT, {
          keys: [key],
          arguments: [token],
        }),
      ),
    );
  };
}

export async function recordAuthenticatedUserRiskSignals(input: {
  userId: string;
  email: string;
  realName: string;
  ip: string;
  dpopThumbprint?: string;
}): Promise<void> {
  try {
    const marker = `avl:account-risk-observation:v1:${hashSecret(
      `user:${input.userId}:network:${input.ip}:dpop:${input.dpopThumbprint ?? "none"}`,
    )}`;
    const accepted = await (
      await getServerRedis()
    ).set(marker, "1", { NX: true, EX: 24 * 60 * 60 });
    if (accepted !== "OK") return;
  } catch {
    // Risk observation is passive monitoring. Authentication must not become
    // unavailable merely because this daily write-coalescing marker is down.
  }
  const now = new Date();
  const expiresAt = new Date(now.getTime() + RISK_SIGNAL_LIFETIME_MS);
  const candidates = candidateSignals({ ...input, device: null }).filter(
    (signal) => signal.type !== RiskSignalType.DEVICE_UNAVAILABLE,
  );
  if (input.dpopThumbprint) {
    candidates.push({
      type: RiskSignalType.AVLPILOT_DPOP_KEY,
      family: RiskSignalFamily.DEVICE,
      value: `avlpilot-dpop:${input.dpopThumbprint}`,
      points: 60,
      confidence: 95,
      summary: "An AVLpilot proof key overlaps another account.",
    });
  }
  await getDatabase().$transaction(async (transaction) => {
    for (const signal of candidates) {
      const current = currentRiskDigest(signal.value);
      const existing = await transaction.riskSignal.findFirst({
        where: {
          userId: input.userId,
          type: signal.type,
          digest: current.digest,
          expiresAt: { gt: now },
        },
        orderBy: { lastSeenAt: "desc" },
        select: { id: true },
      });
      if (existing) {
        await transaction.riskSignal.update({
          where: { id: existing.id },
          data: { lastSeenAt: now, expiresAt },
        });
      } else {
        await transaction.riskSignal.create({
          data: {
            userId: input.userId,
            type: signal.type,
            family: signal.family,
            digest: current.digest,
            keyVersion: current.keyVersion,
            points: signal.points,
            confidence: signal.confidence,
            firstSeenAt: now,
            lastSeenAt: now,
            expiresAt,
          },
        });
      }
    }
  });
}

export async function deleteExpiredRiskSignals(
  now = new Date(),
): Promise<number> {
  const result = await getDatabase().riskSignal.deleteMany({
    where: {
      expiresAt: { lte: now },
      OR: [
        { reviewHold: false },
        { application: { reviewCase: { status: { not: "OPEN" } } } },
      ],
    },
  });
  return result.count;
}
