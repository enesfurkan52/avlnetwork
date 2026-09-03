import "server-only";

import { randomUUID } from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { z } from "zod";

import type { AuthenticatedRequest } from "./auth";
import { getDatabase } from "./db";
import { getServerEnvironment } from "./env";
import { HttpProblem } from "./http";
import { getServerRedis } from "./redis-client";
import { hashSecret } from "./security";

const FIVE_MINUTES_MS = 5 * 60 * 1_000;
const passkeyKey = (purpose: string, id: string) =>
  `avl:admin-passkey:v1:${purpose}:${id}`;

const webAuthnResponseSchema = z.object({
  id: z.string().min(1).max(512),
  rawId: z.string().min(1).max(512),
  response: z.record(z.string(), z.unknown()),
  authenticatorAttachment: z.string().optional(),
  clientExtensionResults: z.record(z.string(), z.unknown()),
  type: z.literal("public-key"),
});

export const passkeyRegistrationResponseSchema = z.object({
  flowId: z.string().uuid(),
  label: z.string().trim().min(2).max(80),
  response: webAuthnResponseSchema,
});

export async function beginAdminPasskeyRegistration(
  auth: AuthenticatedRequest,
) {
  const environment = getServerEnvironment();
  const credentials = await getDatabase().adminWebAuthnCredential.findMany({
    where: { userId: auth.user.id },
    select: { id: true, transports: true },
  });
  const options = await generateRegistrationOptions({
    rpName: "AVL Network Administration",
    rpID: environment.webAuthnRpId,
    userID: new TextEncoder().encode(auth.user.id),
    userName: auth.user.email,
    userDisplayName: auth.user.profile?.displayName ?? auth.user.email,
    timeout: FIVE_MINUTES_MS,
    attestationType: "none",
    excludeCredentials: credentials.map((credential) => ({
      id: credential.id,
      transports: credential.transports as never,
    })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "required",
    },
    supportedAlgorithmIDs: [-7],
  });
  const flowId = randomUUID();
  try {
    await (
      await getServerRedis()
    ).set(
      passkeyKey("registration", flowId),
      JSON.stringify({
        challenge: options.challenge,
        userId: auth.user.id,
        sessionId: auth.session.id,
      }),
      { NX: true, PX: FIVE_MINUTES_MS },
    );
  } catch {
    throw new HttpProblem(
      503,
      "Security service unavailable",
      "Passkey enrollment cannot be safely started right now.",
      undefined,
      { "Retry-After": "30" },
    );
  }
  return { flowId, options };
}

export async function finishAdminPasskeyRegistration(
  auth: AuthenticatedRequest,
  input: z.infer<typeof passkeyRegistrationResponseSchema>,
) {
  let stored: string | null;
  try {
    stored = await (
      await getServerRedis()
    ).getDel(passkeyKey("registration", input.flowId));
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
      "Passkey challenge expired",
      "Start passkey enrollment again.",
    );
  const binding = JSON.parse(stored) as {
    challenge: string;
    userId: string;
    sessionId: string;
  };
  if (binding.userId !== auth.user.id || binding.sessionId !== auth.session.id)
    throw new HttpProblem(
      403,
      "Passkey enrollment rejected",
      "The challenge binding is invalid.",
    );
  const environment = getServerEnvironment();
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: input.response as unknown as RegistrationResponseJSON,
      expectedChallenge: binding.challenge,
      expectedOrigin: environment.webAuthnOrigin,
      expectedRPID: environment.webAuthnRpId,
      requireUserVerification: true,
      supportedAlgorithmIDs: [-7],
    });
  } catch {
    throw new HttpProblem(
      400,
      "Passkey rejected",
      "Passkey verification failed.",
    );
  }
  if (!verification.verified)
    throw new HttpProblem(
      400,
      "Passkey rejected",
      "Passkey verification failed.",
    );
  const info = verification.registrationInfo;
  const credential = await getDatabase().adminWebAuthnCredential.create({
    data: {
      id: info.credential.id,
      userId: auth.user.id,
      publicKey: Buffer.from(info.credential.publicKey),
      counter: info.credential.counter,
      transports: info.credential.transports ?? [],
      deviceType: info.credentialDeviceType,
      backedUp: info.credentialBackedUp,
      label: input.label,
    },
    select: { id: true, label: true, createdAt: true },
  });
  return credential;
}

export async function beginBoundAdminAssertion(
  auth: AuthenticatedRequest,
  purpose: string,
  binding: Record<string, unknown>,
  allowedCredentialIds?: readonly string[],
) {
  const credentials = await getDatabase().adminWebAuthnCredential.findMany({
    where: {
      userId: auth.user.id,
      ...(allowedCredentialIds?.length
        ? { id: { in: [...allowedCredentialIds] } }
        : {}),
    },
  });
  if (!credentials.length)
    throw new HttpProblem(
      428,
      "Passkey required",
      "Enroll a passkey before approving account review decisions.",
      undefined,
      undefined,
      { code: "admin_passkey_required" },
    );
  const environment = getServerEnvironment();
  const options = await generateAuthenticationOptions({
    rpID: environment.webAuthnRpId,
    timeout: FIVE_MINUTES_MS,
    userVerification: "required",
    allowCredentials: credentials.map((credential) => ({
      id: credential.id,
      transports: credential.transports as never,
    })),
  });
  const flowId = randomUUID();
  try {
    await (
      await getServerRedis()
    ).set(
      passkeyKey(purpose, flowId),
      JSON.stringify({
        challenge: options.challenge,
        userId: auth.user.id,
        sessionId: auth.session.id,
        binding,
        allowedCredentialIds: credentials.map((credential) => credential.id),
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
  return { flowId, options };
}

export async function verifyBoundAdminAssertion(
  auth: AuthenticatedRequest,
  purpose: string,
  flowId: string,
  expectedBinding: Record<string, unknown>,
  response: unknown,
  requiredCredentialIds?: readonly string[],
) {
  let stored: string | null;
  try {
    stored = await (await getServerRedis()).getDel(passkeyKey(purpose, flowId));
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
      "Passkey challenge expired",
      "Start approval again.",
    );
  const challenge = JSON.parse(stored) as {
    challenge: string;
    userId: string;
    sessionId: string;
    binding: Record<string, unknown>;
    allowedCredentialIds?: string[];
  };
  if (
    challenge.userId !== auth.user.id ||
    challenge.sessionId !== auth.session.id ||
    JSON.stringify(challenge.binding) !== JSON.stringify(expectedBinding)
  ) {
    throw new HttpProblem(
      403,
      "Passkey approval rejected",
      "The approval binding changed.",
    );
  }
  const parsed = webAuthnResponseSchema.parse(response);
  const allowedCredentialIds =
    requiredCredentialIds ?? challenge.allowedCredentialIds;
  if (allowedCredentialIds?.length && !allowedCredentialIds.includes(parsed.id))
    throw new HttpProblem(
      403,
      "Passkey approval rejected",
      "This passkey is not authorized for the requested operation.",
    );
  const credential = await getDatabase().adminWebAuthnCredential.findFirst({
    where: { id: parsed.id, userId: auth.user.id },
  });
  if (!credential)
    throw new HttpProblem(
      403,
      "Passkey approval rejected",
      "The passkey is not registered.",
    );
  const environment = getServerEnvironment();
  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: parsed as unknown as AuthenticationResponseJSON,
      expectedChallenge: challenge.challenge,
      expectedOrigin: environment.webAuthnOrigin,
      expectedRPID: environment.webAuthnRpId,
      credential: {
        id: credential.id,
        publicKey: new Uint8Array(credential.publicKey),
        counter: Number(credential.counter),
        transports: credential.transports as never,
      },
      requireUserVerification: true,
    });
  } catch {
    throw new HttpProblem(
      400,
      "Passkey approval rejected",
      "Passkey verification failed.",
    );
  }
  if (!verification.verified || !verification.authenticationInfo.userVerified)
    throw new HttpProblem(
      400,
      "Passkey approval rejected",
      "Passkey verification failed.",
    );
  const advanced = await getDatabase().adminWebAuthnCredential.updateMany({
    where: { id: credential.id, counter: credential.counter },
    data: {
      counter: verification.authenticationInfo.newCounter,
      lastUsedAt: new Date(),
      backedUp: verification.authenticationInfo.credentialBackedUp,
      deviceType: verification.authenticationInfo.credentialDeviceType,
    },
  });
  if (advanced.count !== 1)
    throw new HttpProblem(
      409,
      "Passkey replay rejected",
      "The passkey state changed. Start the approval again.",
    );
  return {
    credentialId: credential.id,
    challengeDigest: hashSecret(
      `admin-passkey-challenge:${challenge.challenge}`,
    ),
  };
}
