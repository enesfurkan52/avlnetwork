// @vitest-environment node

import { generateKeyPairSync, sign } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { registrationProofMessage } from "@/lib/registration-device-proof";

const redisState = vi.hoisted(() => new Map<string, string>());

vi.mock("./rate-limit", () => ({ enforceRateLimit: vi.fn() }));
vi.mock("./redis-client", () => ({
  getServerRedis: vi.fn(async () => ({
    set: async (key: string, value: string) => {
      if (redisState.has(key)) return null;
      redisState.set(key, value);
      return "OK";
    },
    getDel: async (key: string) => {
      const value = redisState.get(key) ?? null;
      redisState.delete(key);
      return value;
    },
  })),
}));

import {
  issueRegistrationDeviceChallenge,
  verifyRegistrationDeviceProof,
} from "./registration-device";

const registration = {
  email: "pilot@example.com",
  realName: "Test Pilot",
  countryCode: "TR",
  preferredSimulator: "msfs2024",
  acceptRules: true,
};

describe("registration device proof", () => {
  beforeEach(() => redisState.clear());

  it("accepts a valid non-secret public-key proof only once", async () => {
    const challenge = await issueRegistrationDeviceChallenge("203.0.113.10");
    const { publicKey, privateKey } = generateKeyPairSync("ec", {
      namedCurve: "P-256",
    });
    const jwk = publicKey.export({ format: "jwk" });
    const signature = sign(
      "sha256",
      Buffer.from(
        registrationProofMessage({
          challengeId: challenge.challengeId,
          nonce: challenge.nonce,
          ...registration,
        }),
      ),
      { key: privateKey, dsaEncoding: "ieee-p1363" },
    ).toString("base64url");
    const proof = {
      challengeId: challenge.challengeId,
      nonce: challenge.nonce,
      publicKey: {
        kty: "EC" as const,
        crv: "P-256" as const,
        x: jwk.x!,
        y: jwk.y!,
      },
      signature,
    };

    const verified = await verifyRegistrationDeviceProof(proof, registration);
    expect(verified?.thumbprint).toMatch(/^[A-Za-z0-9_-]{43}$/);
    await expect(
      verifyRegistrationDeviceProof(proof, registration),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("rejects a proof bound to different registration data", async () => {
    const challenge = await issueRegistrationDeviceChallenge("203.0.113.11");
    const { publicKey, privateKey } = generateKeyPairSync("ec", {
      namedCurve: "P-256",
    });
    const jwk = publicKey.export({ format: "jwk" });
    const signature = sign(
      "sha256",
      Buffer.from(
        registrationProofMessage({
          challengeId: challenge.challengeId,
          nonce: challenge.nonce,
          ...registration,
        }),
      ),
      { key: privateKey, dsaEncoding: "ieee-p1363" },
    ).toString("base64url");

    await expect(
      verifyRegistrationDeviceProof(
        {
          challengeId: challenge.challengeId,
          nonce: challenge.nonce,
          publicKey: {
            kty: "EC",
            crv: "P-256",
            x: jwk.x!,
            y: jwk.y!,
          },
          signature,
        },
        { ...registration, email: "attacker@example.com" },
      ),
    ).rejects.toMatchObject({ status: 400 });
  });
});
