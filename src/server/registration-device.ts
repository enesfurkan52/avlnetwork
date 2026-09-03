import "server-only";

import {
  createHash,
  createPublicKey,
  randomBytes,
  randomUUID,
  verify,
  type JsonWebKey,
} from "node:crypto";
import { z } from "zod";

import { registrationProofMessage } from "@/lib/registration-device-proof";

import { enforceRateLimit } from "./rate-limit";
import { getServerRedis } from "./redis-client";
import { HttpProblem } from "./http";

const FIVE_MINUTES_MS = 5 * 60 * 1_000;
const challengeKey = (id: string) =>
  `avl:registration-device-challenge:v1:${id}`;

export const registrationDeviceProofSchema = z.object({
  challengeId: z.string().uuid(),
  nonce: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/),
  publicKey: z.object({
    kty: z.literal("EC"),
    crv: z.literal("P-256"),
    x: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    y: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  }),
  signature: z.string().regex(/^[A-Za-z0-9_-]{80,128}$/),
});

export type RegistrationDeviceProof = z.infer<
  typeof registrationDeviceProofSchema
>;

export async function issueRegistrationDeviceChallenge(ip: string) {
  await enforceRateLimit(
    "registration-device-challenge:ip",
    ip,
    20,
    15 * 60 * 1_000,
  );
  const id = randomUUID();
  const nonce = randomBytes(32).toString("base64url");
  const issuedAt = new Date();
  try {
    await (
      await getServerRedis()
    ).set(
      challengeKey(id),
      JSON.stringify({ nonce, issuedAt: issuedAt.toISOString() }),
      { NX: true, PX: FIVE_MINUTES_MS },
    );
  } catch {
    throw new HttpProblem(
      503,
      "Security service unavailable",
      "Registration cannot be safely processed right now. Try again shortly.",
      undefined,
      { "Retry-After": "30" },
    );
  }
  return {
    challengeId: id,
    nonce,
    expiresAtUtc: new Date(issuedAt.getTime() + FIVE_MINUTES_MS).toISOString(),
  };
}

export async function verifyRegistrationDeviceProof(
  proof: RegistrationDeviceProof | undefined,
  registration: {
    email: string;
    realName: string;
    countryCode: string;
    preferredSimulator: string;
    acceptRules: boolean;
  },
): Promise<{ thumbprint: string } | null> {
  if (!proof) return null;
  let stored: string | null;
  try {
    stored = await (
      await getServerRedis()
    ).getDel(challengeKey(proof.challengeId));
  } catch {
    throw new HttpProblem(
      503,
      "Security service unavailable",
      "Registration cannot be safely processed right now. Try again shortly.",
      undefined,
      { "Retry-After": "30" },
    );
  }
  if (!stored) {
    throw new HttpProblem(
      400,
      "Device proof expired",
      "Restart account creation and try again.",
      undefined,
      undefined,
      { code: "registration_device_challenge_invalid" },
    );
  }
  const challenge = JSON.parse(stored) as { nonce?: unknown };
  if (challenge.nonce !== proof.nonce) {
    throw new HttpProblem(
      400,
      "Device proof rejected",
      "Restart account creation and try again.",
      undefined,
      undefined,
      { code: "registration_device_proof_invalid" },
    );
  }
  const message = registrationProofMessage({
    challengeId: proof.challengeId,
    nonce: proof.nonce,
    ...registration,
  });
  let accepted = false;
  try {
    const key = createPublicKey({
      key: proof.publicKey as JsonWebKey,
      format: "jwk",
    });
    accepted = verify(
      "sha256",
      Buffer.from(message, "utf8"),
      { key, dsaEncoding: "ieee-p1363" },
      Buffer.from(proof.signature, "base64url"),
    );
  } catch {
    accepted = false;
  }
  if (!accepted) {
    throw new HttpProblem(
      400,
      "Device proof rejected",
      "Restart account creation and try again.",
      undefined,
      undefined,
      { code: "registration_device_proof_invalid" },
    );
  }
  const canonicalJwk = JSON.stringify({
    crv: proof.publicKey.crv,
    kty: proof.publicKey.kty,
    x: proof.publicKey.x,
    y: proof.publicKey.y,
  });
  return {
    thumbprint: createHash("sha256").update(canonicalJwk).digest("base64url"),
  };
}
