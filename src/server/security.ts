import "server-only";

import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";

import { argon2id, hash, verify } from "argon2";
import {
  decodeProtectedHeader,
  jwtVerify,
  SignJWT,
  type JWTPayload,
} from "jose";

import { getServerEnvironment } from "./env";

const ACCESS_TOKEN_LIFETIME_SECONDS = 15 * 60;

export function normalizeEmail(email: string): string {
  return email.trim().normalize("NFKC").toLocaleLowerCase("en-US");
}

export function formatPilotId(pilotNumber: number): string {
  return `AVL${pilotNumber.toString().padStart(4, "0")}`;
}

export async function hashPassword(password: string): Promise<string> {
  return hash(password, {
    type: argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });
}

let dummyHash: Promise<string> | undefined;

export async function passwordMatches(
  passwordHash: string | null,
  password: string,
): Promise<boolean> {
  dummyHash ??= hashPassword("Dummy-password-only-for-timing-2026!");
  try {
    return await verify(passwordHash ?? (await dummyHash), password);
  } catch {
    return false;
  }
}

export function createOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSecret(value: string): string {
  return createHmac("sha256", getServerEnvironment().tokenHashSecret)
    .update(value)
    .digest("hex");
}

export interface AccessTokenClaims {
  userId: string;
  sessionId: string;
  pilotId: string;
  audience: "web" | "avlpilot";
  proofKeyThumbprint?: string;
}

interface AccessTokenKey {
  id: string;
  value: Uint8Array;
}

function tokenKey(secret: string): AccessTokenKey {
  return {
    id: createHash("sha256").update(secret).digest("base64url").slice(0, 16),
    value: new TextEncoder().encode(secret),
  };
}

function accessTokenKeys(): readonly AccessTokenKey[] {
  const environment = getServerEnvironment();
  return [
    tokenKey(environment.accessTokenSecret),
    ...(environment.previousAccessTokenSecret
      ? [tokenKey(environment.previousAccessTokenSecret)]
      : []),
  ];
}

export async function createAccessToken(
  claims: AccessTokenClaims,
): Promise<string> {
  const key = accessTokenKeys()[0]!;
  return new SignJWT({
    sid: claims.sessionId,
    pid: claims.pilotId,
    typ: "access",
    ...(claims.proofKeyThumbprint
      ? { cnf: { jkt: claims.proofKeyThumbprint } }
      : {}),
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT", kid: key.id })
    .setSubject(claims.userId)
    .setIssuer(getServerEnvironment().issuer)
    .setAudience(claims.audience)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_LIFETIME_SECONDS}s`)
    .setJti(randomUUID())
    .sign(key.value);
}

export async function verifyAccessToken(
  token: string,
  audiences: readonly ("web" | "avlpilot")[],
): Promise<AccessTokenClaims> {
  const header = decodeProtectedHeader(token);
  if (header.alg !== "HS256")
    throw new Error("Invalid access token algorithm.");
  const keys = accessTokenKeys();
  const candidates =
    typeof header.kid === "string"
      ? keys.filter((candidate) => candidate.id === header.kid)
      : keys;
  if (candidates.length === 0)
    throw new Error("Unknown access token signing key.");
  let payload: JWTPayload | undefined;
  let verificationError: unknown;
  for (const candidate of candidates) {
    try {
      const result = await jwtVerify(token, candidate.value, {
        issuer: getServerEnvironment().issuer,
        audience: [...audiences],
        algorithms: ["HS256"],
      });
      payload = result.payload;
      break;
    } catch (error) {
      verificationError = error;
    }
  }
  if (!payload) throw verificationError ?? new Error("Invalid access token.");
  if (
    payload.typ !== "access" ||
    typeof payload.sub !== "string" ||
    typeof payload.sid !== "string" ||
    typeof payload.pid !== "string" ||
    (payload.aud !== "web" && payload.aud !== "avlpilot")
  ) {
    throw new Error("Invalid access token claims.");
  }
  const confirmation = payload.cnf;
  const proofKeyThumbprint =
    typeof confirmation === "object" &&
    confirmation !== null &&
    typeof (confirmation as { jkt?: unknown }).jkt === "string"
      ? (confirmation as { jkt: string }).jkt
      : undefined;
  return {
    userId: payload.sub,
    sessionId: payload.sid,
    pilotId: payload.pid,
    audience: payload.aud,
    ...(proofKeyThumbprint ? { proofKeyThumbprint } : {}),
  };
}

export const accessTokenLifetimeSeconds = ACCESS_TOKEN_LIFETIME_SECONDS;
