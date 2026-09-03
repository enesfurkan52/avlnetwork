import "server-only";

import { createHash } from "node:crypto";

import {
  calculateJwkThumbprint,
  decodeProtectedHeader,
  importJWK,
  jwtVerify,
  type JWK,
} from "jose";
import { z } from "zod";

import { HttpProblem } from "./http";
import { getServerEnvironment } from "./env";
import { getServerRedis } from "./redis-client";
import { hashSecret } from "./security";

export const dpopPublicJwkSchema = z
  .object({
    kty: z.literal("EC"),
    crv: z.literal("P-256"),
    x: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    y: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  })
  .strict();

export type DpopPublicJwk = z.infer<typeof dpopPublicJwkSchema>;

function canonicalTarget(request: Request): string {
  const requestUrl = new URL(request.url);
  const publicApiOrigin = new URL(getServerEnvironment().apiPublicOrigin)
    .origin;
  return `${publicApiOrigin}${requestUrl.pathname}`;
}

function accessTokenHash(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}

export async function dpopThumbprint(jwk: DpopPublicJwk): Promise<string> {
  return calculateJwkThumbprint(jwk as JWK, "sha256");
}

export async function verifyDpopProof(
  request: Request,
  expectedThumbprint: string,
  accessToken?: string,
): Promise<void> {
  const proof = request.headers.get("dpop");
  if (!proof)
    throw new HttpProblem(
      401,
      "Client proof required",
      "Restart AVLpilot and sign in again.",
      undefined,
      undefined,
      { code: "DPOP_PROOF_REQUIRED" },
    );

  let replayKey: string;
  try {
    const header = decodeProtectedHeader(proof);
    const parsedJwk = dpopPublicJwkSchema.parse(header.jwk);
    if (
      header.alg !== "ES256" ||
      typeof header.typ !== "string" ||
      header.typ.toLowerCase() !== "dpop+jwt"
    )
      throw new Error("Invalid proof header.");
    const thumbprint = await dpopThumbprint(parsedJwk);
    if (thumbprint !== expectedThumbprint)
      throw new Error("Proof key does not match the session.");

    const verified = await jwtVerify(
      proof,
      await importJWK(parsedJwk as JWK, "ES256"),
      {
        algorithms: ["ES256"],
        typ: "dpop+jwt",
        // Match the manual ±60s iat window below. Clients with mild clock
        // skew (common on Windows) otherwise fail jose's default 5s future
        // tolerance with "iat should be in the past" before our check runs.
        clockTolerance: 60,
        maxTokenAge: "60s",
      },
    );
    const { payload } = verified;
    if (
      payload.htm !== request.method.toUpperCase() ||
      payload.htu !== canonicalTarget(request) ||
      typeof payload.jti !== "string" ||
      payload.jti.length < 16 ||
      payload.jti.length > 128 ||
      typeof payload.iat !== "number" ||
      Math.abs(Math.floor(Date.now() / 1000) - payload.iat) > 60
    )
      throw new Error("Invalid proof claims.");
    if (accessToken && payload.ath !== accessTokenHash(accessToken))
      throw new Error("Access token proof mismatch.");
    if (!accessToken && payload.ath !== undefined)
      throw new Error("Unexpected access token proof.");

    replayKey = hashSecret(`dpop:${thumbprint}:${payload.jti}`);
  } catch {
    throw new HttpProblem(
      401,
      "Client proof rejected",
      "Restart AVLpilot and sign in again.",
      undefined,
      undefined,
      { code: "DPOP_PROOF_REJECTED" },
    );
  }

  let accepted: string | null;
  try {
    accepted = await (
      await getServerRedis()
    ).set(`avl:dpop:replay:v1:${replayKey}`, "1", { NX: true, EX: 120 });
  } catch {
    throw new HttpProblem(
      503,
      "Security service unavailable",
      "Please retry in a moment.",
      undefined,
      undefined,
      { code: "SECURITY_SERVICE_UNAVAILABLE" },
    );
  }

  if (!accepted)
    throw new HttpProblem(
      401,
      "Client proof rejected",
      "Restart AVLpilot and sign in again.",
      undefined,
      undefined,
      { code: "DPOP_PROOF_REPLAYED" },
    );
}

export async function enrollDpopProof(
  request: Request,
  jwk: DpopPublicJwk,
): Promise<string> {
  const thumbprint = await dpopThumbprint(jwk);
  await verifyDpopProof(request, thumbprint);
  return thumbprint;
}
