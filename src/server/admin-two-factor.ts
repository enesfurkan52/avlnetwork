import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomInt,
  randomUUID,
} from "node:crypto";
import QRCode from "qrcode";
import { z } from "zod";

import type { AuthenticatedRequest } from "./auth";
import { writeAudit } from "./audit";
import { getDatabase } from "./db";
import { getServerEnvironment } from "./env";
import { HttpProblem } from "./http";
import { enforceRateLimit } from "./rate-limit";
import { getServerRedis } from "./redis-client";
import { hashSecret, passwordMatches } from "./security";
import {
  encodeBase32,
  findMatchingTotpCounter,
  normalizeRecoveryCode,
} from "./totp";

const FIVE_MINUTES_MS = 5 * 60 * 1_000;
const TEN_MINUTES_MS = 10 * 60 * 1_000;
const RECOVERY_CODE_COUNT = 10;
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const enrollmentKey = (flowId: string) =>
  `avl:admin-totp:v1:enrollment:${flowId}`;
const challengeKey = (purpose: string, flowId: string) =>
  `avl:admin-totp:v1:${purpose}:${flowId}`;

export const adminTotpEnrollmentStartSchema = z.object({
  label: z.string().trim().min(2).max(80),
  password: z.string().min(1).max(128),
});

export const adminTotpEnrollmentCompleteSchema = z.object({
  flowId: z.string().uuid(),
  code: z.string().trim().min(6).max(32),
});

export const adminTotpCodeSchema = z.object({
  code: z.string().trim().min(6).max(32),
});

export const adminTotpStepUpSchema = z.object({
  flowId: z.string().uuid(),
  code: z.string().trim().min(6).max(32),
});

interface EncryptedSecret {
  ciphertext: Buffer;
  nonce: Buffer;
  authTag: Buffer;
  keyVersion: string;
}

function encryptionKey(secret: string): Buffer {
  return createHash("sha256")
    .update(`avl-network-admin-totp:${secret}`)
    .digest();
}

function secretAad(userId: string, keyVersion: string): Buffer {
  return Buffer.from(`AVL Network admin TOTP|${userId}|${keyVersion}`, "utf8");
}

function encryptSecret(userId: string, secret: Uint8Array): EncryptedSecret {
  const key = getServerEnvironment().adminTotpEncryptionKeys[0]!;
  const nonce = randomBytes(12);
  const cipher = createCipheriv(
    "aes-256-gcm",
    encryptionKey(key.secret),
    nonce,
  );
  cipher.setAAD(secretAad(userId, key.version));
  const ciphertext = Buffer.concat([
    cipher.update(Buffer.from(secret)),
    cipher.final(),
  ]);
  return {
    ciphertext,
    nonce,
    authTag: cipher.getAuthTag(),
    keyVersion: key.version,
  };
}

function decryptSecret(userId: string, encrypted: EncryptedSecret): Buffer {
  const key = getServerEnvironment().adminTotpEncryptionKeys.find(
    (candidate) => candidate.version === encrypted.keyVersion,
  );
  if (!key)
    throw new HttpProblem(
      503,
      "Two-factor key unavailable",
      "The administrator authenticator key cannot be opened right now.",
    );
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      encryptionKey(key.secret),
      encrypted.nonce,
    );
    decipher.setAAD(secretAad(userId, encrypted.keyVersion));
    decipher.setAuthTag(encrypted.authTag);
    return Buffer.concat([
      decipher.update(encrypted.ciphertext),
      decipher.final(),
    ]);
  } catch {
    throw new HttpProblem(
      503,
      "Two-factor key unavailable",
      "The administrator authenticator key cannot be opened right now.",
    );
  }
}

function serializeEncryptedSecret(value: EncryptedSecret) {
  return {
    ciphertext: value.ciphertext.toString("base64"),
    nonce: value.nonce.toString("base64"),
    authTag: value.authTag.toString("base64"),
    keyVersion: value.keyVersion,
  };
}

function parseEncryptedSecret(value: {
  ciphertext: string;
  nonce: string;
  authTag: string;
  keyVersion: string;
}): EncryptedSecret {
  return {
    ciphertext: Buffer.from(value.ciphertext, "base64"),
    nonce: Buffer.from(value.nonce, "base64"),
    authTag: Buffer.from(value.authTag, "base64"),
    keyVersion: value.keyVersion,
  };
}

function databaseBytes(value: Uint8Array): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(value);
}

function formatManualKey(value: string): string {
  return value.match(/.{1,4}/g)?.join(" ") ?? value;
}

function createRecoveryCodes(): string[] {
  return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const value = Array.from(
      { length: 12 },
      () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)]!,
    ).join("");
    return value.match(/.{1,4}/g)?.join("-") ?? value;
  });
}

function recoveryCodeHash(credentialId: string, code: string): string {
  return hashSecret(`admin-totp-recovery:${credentialId}:${code}`);
}

async function activeCredential(userId: string) {
  const credential = await getDatabase().adminTotpCredential.findUnique({
    where: { userId },
  });
  if (
    !credential ||
    !credential.enabledAt ||
    credential.disabledAt ||
    !credential.secretCiphertext ||
    !credential.secretNonce ||
    !credential.secretAuthTag ||
    !credential.secretKeyVersion
  ) {
    throw new HttpProblem(
      428,
      "Two-factor authentication required",
      "Set up an authenticator app in Admin Security before continuing.",
      undefined,
      undefined,
      { code: "admin_totp_required" },
    );
  }
  return credential;
}

export async function getAdminTotpStatus(userId: string) {
  const credential = await getDatabase().adminTotpCredential.findUnique({
    where: { userId },
    select: {
      id: true,
      label: true,
      enabledAt: true,
      disabledAt: true,
      lastUsedAt: true,
      recoveryCodes: {
        where: { consumedAt: null },
        select: { id: true },
      },
    },
  });
  const enabled = Boolean(credential?.enabledAt && !credential.disabledAt);
  return {
    enabled,
    label: enabled ? credential!.label : null,
    enabledAt: enabled ? credential!.enabledAt : null,
    lastUsedAt: enabled ? credential!.lastUsedAt : null,
    recoveryCodesRemaining: enabled ? credential!.recoveryCodes.length : 0,
  };
}

export async function beginAdminTotpEnrollment(
  auth: AuthenticatedRequest,
  input: z.infer<typeof adminTotpEnrollmentStartSchema>,
) {
  await enforceRateLimit(
    "admin:totp:enrollment",
    auth.user.id,
    5,
    15 * 60 * 1_000,
  );
  if (!(await passwordMatches(auth.user.passwordHash, input.password)))
    throw new HttpProblem(
      401,
      "Password confirmation failed",
      "Enter your current account password to set up two-factor authentication.",
    );
  const current = await getDatabase().adminTotpCredential.findUnique({
    where: { userId: auth.user.id },
    select: { enabledAt: true, disabledAt: true },
  });
  if (current?.enabledAt && !current.disabledAt)
    throw new HttpProblem(
      409,
      "Two-factor authentication already enabled",
      "Disable the existing authenticator before enrolling a replacement.",
    );

  const secret = randomBytes(20);
  const encodedSecret = encodeBase32(secret);
  const encrypted = encryptSecret(auth.user.id, secret);
  const issuer = "AVL Network";
  const accountLabel = auth.user.email;
  const label = `${issuer}:${accountLabel}`;
  const uri = new URL(`otpauth://totp/${encodeURIComponent(label)}`);
  uri.searchParams.set("secret", encodedSecret);
  uri.searchParams.set("issuer", issuer);
  uri.searchParams.set("algorithm", "SHA1");
  uri.searchParams.set("digits", "6");
  uri.searchParams.set("period", "30");
  const flowId = randomUUID();
  try {
    await (
      await getServerRedis()
    ).set(
      enrollmentKey(flowId),
      JSON.stringify({
        userId: auth.user.id,
        sessionId: auth.session.id,
        label: input.label,
        encrypted: serializeEncryptedSecret(encrypted),
      }),
      { NX: true, PX: TEN_MINUTES_MS },
    );
  } catch {
    throw new HttpProblem(
      503,
      "Security service unavailable",
      "Authenticator enrollment cannot be safely started right now.",
      undefined,
      { "Retry-After": "30" },
    );
  }
  return {
    flowId,
    issuer,
    accountLabel,
    manualKey: formatManualKey(encodedSecret),
    qrCodeDataUrl: await QRCode.toDataURL(uri.toString(), {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 280,
    }),
    expiresInSeconds: TEN_MINUTES_MS / 1_000,
  };
}

export async function finishAdminTotpEnrollment(
  auth: AuthenticatedRequest,
  input: z.infer<typeof adminTotpEnrollmentCompleteSchema>,
) {
  let stored: string | null;
  try {
    stored = await (await getServerRedis()).get(enrollmentKey(input.flowId));
  } catch {
    throw new HttpProblem(
      503,
      "Security service unavailable",
      "Try again shortly.",
    );
  }
  if (!stored)
    throw new HttpProblem(
      400,
      "Authenticator enrollment expired",
      "Start two-factor setup again.",
    );
  const enrollment = JSON.parse(stored) as {
    userId: string;
    sessionId: string;
    label: string;
    encrypted: ReturnType<typeof serializeEncryptedSecret>;
  };
  if (
    enrollment.userId !== auth.user.id ||
    enrollment.sessionId !== auth.session.id
  )
    throw new HttpProblem(
      403,
      "Authenticator enrollment rejected",
      "The setup session binding is invalid.",
    );
  const encrypted = parseEncryptedSecret(enrollment.encrypted);
  const secret = decryptSecret(auth.user.id, encrypted);
  const counter = findMatchingTotpCounter(secret, input.code);
  if (counter === null)
    throw new HttpProblem(
      400,
      "Authenticator code rejected",
      "Enter the current six-digit code from your authenticator app.",
    );

  let consumed: string | null;
  try {
    consumed = await (
      await getServerRedis()
    ).getDel(enrollmentKey(input.flowId));
  } catch {
    throw new HttpProblem(
      503,
      "Security service unavailable",
      "Try again shortly.",
    );
  }
  if (consumed !== stored)
    throw new HttpProblem(
      409,
      "Authenticator enrollment changed",
      "Start two-factor setup again.",
    );

  const recoveryCodes = createRecoveryCodes();
  const credential = await getDatabase().$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${auth.user.id}))::text AS "lock"`;
    const saved = await transaction.adminTotpCredential.upsert({
      where: { userId: auth.user.id },
      create: {
        userId: auth.user.id,
        label: enrollment.label,
        secretCiphertext: databaseBytes(encrypted.ciphertext),
        secretNonce: databaseBytes(encrypted.nonce),
        secretAuthTag: databaseBytes(encrypted.authTag),
        secretKeyVersion: encrypted.keyVersion,
        lastUsedCounter: counter,
        enabledAt: new Date(),
      },
      update: {
        label: enrollment.label,
        secretCiphertext: databaseBytes(encrypted.ciphertext),
        secretNonce: databaseBytes(encrypted.nonce),
        secretAuthTag: databaseBytes(encrypted.authTag),
        secretKeyVersion: encrypted.keyVersion,
        lastUsedCounter: counter,
        enabledAt: new Date(),
        disabledAt: null,
        lastUsedAt: null,
      },
    });
    await transaction.adminTotpRecoveryCode.deleteMany({
      where: { credentialId: saved.id },
    });
    await transaction.adminTotpRecoveryCode.createMany({
      data: recoveryCodes.map((code) => ({
        credentialId: saved.id,
        codeHash: recoveryCodeHash(saved.id, normalizeRecoveryCode(code)!),
      })),
    });
    return saved;
  });
  await writeAudit({
    event: "ADMIN_TOTP_ENABLED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
    metadata: { credentialId: credential.id },
  });
  return { enabled: true, recoveryCodes };
}

async function verifyActiveCredentialCode(
  auth: AuthenticatedRequest,
  code: string,
) {
  await enforceRateLimit(
    "admin:totp:verification",
    auth.user.id,
    10,
    FIVE_MINUTES_MS,
  );
  const credential = await activeCredential(auth.user.id);
  const encrypted: EncryptedSecret = {
    ciphertext: Buffer.from(credential.secretCiphertext!),
    nonce: Buffer.from(credential.secretNonce!),
    authTag: Buffer.from(credential.secretAuthTag!),
    keyVersion: credential.secretKeyVersion!,
  };
  const counter = findMatchingTotpCounter(
    decryptSecret(auth.user.id, encrypted),
    code,
  );
  if (counter !== null) {
    const advanced = await getDatabase().adminTotpCredential.updateMany({
      where: {
        id: credential.id,
        enabledAt: { not: null },
        disabledAt: null,
        OR: [{ lastUsedCounter: null }, { lastUsedCounter: { lt: counter } }],
      },
      data: { lastUsedCounter: counter, lastUsedAt: new Date() },
    });
    if (advanced.count !== 1)
      throw new HttpProblem(
        409,
        "Authenticator replay rejected",
        "Wait for a new authenticator code and try again.",
      );
    return { credentialId: credential.id, method: "totp" as const };
  }

  const recoveryCode = normalizeRecoveryCode(code);
  if (recoveryCode) {
    const consumed = await getDatabase().$transaction(async (transaction) => {
      const updated = await transaction.adminTotpRecoveryCode.updateMany({
        where: {
          credentialId: credential.id,
          codeHash: recoveryCodeHash(credential.id, recoveryCode),
          consumedAt: null,
        },
        data: { consumedAt: new Date() },
      });
      if (updated.count === 1)
        await transaction.adminTotpCredential.update({
          where: { id: credential.id },
          data: { lastUsedAt: new Date() },
        });
      return updated.count === 1;
    });
    if (consumed)
      return { credentialId: credential.id, method: "recovery" as const };
  }

  await writeAudit({
    event: "ADMIN_TOTP_VERIFICATION_FAILED",
    outcome: "FAILURE",
    userId: auth.user.id,
    sessionId: auth.session.id,
  });
  throw new HttpProblem(
    401,
    "Two-factor verification failed",
    "Enter a current authenticator code or an unused recovery code.",
  );
}

export async function beginBoundAdminTotpChallenge(
  auth: AuthenticatedRequest,
  purpose: string,
  binding: Record<string, unknown>,
) {
  const credential = await activeCredential(auth.user.id);
  const flowId = randomUUID();
  const nonce = randomBytes(32).toString("base64url");
  try {
    await (
      await getServerRedis()
    ).set(
      challengeKey(purpose, flowId),
      JSON.stringify({
        userId: auth.user.id,
        sessionId: auth.session.id,
        binding,
        nonce,
      }),
      { NX: true, PX: FIVE_MINUTES_MS },
    );
  } catch {
    throw new HttpProblem(
      503,
      "Security service unavailable",
      "Try again shortly.",
    );
  }
  const recoveryCodesRemaining =
    await getDatabase().adminTotpRecoveryCode.count({
      where: { credentialId: credential.id, consumedAt: null },
    });
  return {
    flowId,
    factorLabel: credential.label,
    recoveryCodesRemaining,
    expiresInSeconds: FIVE_MINUTES_MS / 1_000,
  };
}

export async function verifyBoundAdminTotpChallenge(
  auth: AuthenticatedRequest,
  purpose: string,
  flowId: string,
  expectedBinding: Record<string, unknown>,
  code: string,
) {
  let stored: string | null;
  try {
    stored = await (
      await getServerRedis()
    ).getDel(challengeKey(purpose, flowId));
  } catch {
    throw new HttpProblem(
      503,
      "Security service unavailable",
      "Try again shortly.",
    );
  }
  if (!stored)
    throw new HttpProblem(
      400,
      "Two-factor challenge expired",
      "Start the protected admin action again.",
    );
  const challenge = JSON.parse(stored) as {
    userId: string;
    sessionId: string;
    binding: Record<string, unknown>;
    nonce: string;
  };
  if (
    challenge.userId !== auth.user.id ||
    challenge.sessionId !== auth.session.id ||
    JSON.stringify(challenge.binding) !== JSON.stringify(expectedBinding)
  )
    throw new HttpProblem(
      403,
      "Two-factor approval rejected",
      "The protected action binding changed.",
    );
  const verified = await verifyActiveCredentialCode(auth, code);
  return {
    factorId: verified.credentialId,
    method: verified.method,
    challengeDigest: hashSecret(`admin-totp-challenge:${challenge.nonce}`),
  };
}

export async function regenerateAdminTotpRecoveryCodes(
  auth: AuthenticatedRequest,
  code: string,
) {
  const proof = await verifyActiveCredentialCode(auth, code);
  const recoveryCodes = createRecoveryCodes();
  await getDatabase().$transaction(async (transaction) => {
    await transaction.adminTotpRecoveryCode.deleteMany({
      where: { credentialId: proof.credentialId },
    });
    await transaction.adminTotpRecoveryCode.createMany({
      data: recoveryCodes.map((recoveryCode) => ({
        credentialId: proof.credentialId,
        codeHash: recoveryCodeHash(
          proof.credentialId,
          normalizeRecoveryCode(recoveryCode)!,
        ),
      })),
    });
  });
  await writeAudit({
    event: "ADMIN_TOTP_RECOVERY_CODES_ROTATED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
    metadata: { credentialId: proof.credentialId, method: proof.method },
  });
  return { recoveryCodes };
}

export async function disableAdminTotp(
  auth: AuthenticatedRequest,
  code: string,
) {
  const proof = await verifyActiveCredentialCode(auth, code);
  await getDatabase().$transaction([
    getDatabase().adminTotpRecoveryCode.deleteMany({
      where: { credentialId: proof.credentialId },
    }),
    getDatabase().adminTotpCredential.update({
      where: { id: proof.credentialId },
      data: {
        secretCiphertext: null,
        secretNonce: null,
        secretAuthTag: null,
        secretKeyVersion: null,
        lastUsedCounter: null,
        disabledAt: new Date(),
      },
    }),
  ]);
  await writeAudit({
    event: "ADMIN_TOTP_DISABLED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
    metadata: { credentialId: proof.credentialId, method: proof.method },
  });
  return { enabled: false };
}
