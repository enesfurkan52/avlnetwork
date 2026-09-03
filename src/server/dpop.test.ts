// @vitest-environment node

import { createHash } from "node:crypto";

import {
  calculateJwkThumbprint,
  exportJWK,
  generateKeyPair,
  SignJWT,
} from "jose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  set: vi.fn<(...arguments_: unknown[]) => Promise<string | null>>(),
}));

vi.mock("./redis-client", () => ({
  getServerRedis: async () => ({ set: mocks.set }),
}));

import { dpopThumbprint, verifyDpopProof } from "./dpop";

beforeAll(() => {
  process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
  process.env.AUTH_ACCESS_TOKEN_SECRET =
    "test-access-secret-that-is-longer-than-32-characters";
  process.env.AUTH_TOKEN_HASH_SECRET =
    "test-token-secret-that-is-different-and-long-enough";
  process.env.NETWORK_TICKET_HASH_SECRET =
    "test-network-ticket-secret-that-is-long-enough";
  process.env.AUTH_ISSUER = "avl-network-test";
  process.env.APP_URL = "https://aviation-lounge.com";
  process.env.AVL_API_PUBLIC_ORIGIN = "https://api.aviation-lounge.com";
  process.env.MAIL_TRANSPORT = "development";
});

beforeEach(() => {
  mocks.set.mockResolvedValue("OK");
});

describe("DPoP request proofs", () => {
  it("accepts a fresh ES256 proof bound to method, URL and access token", async () => {
    const { privateKey, publicKey } = await generateKeyPair("ES256");
    const jwk = await exportJWK(publicKey);
    const accessToken = "bound-access-token";
    const proof = await new SignJWT({
      htm: "POST",
      htu: "https://api.aviation-lounge.com/api/v1/test",
      ath: createHash("sha256").update(accessToken).digest("base64url"),
    })
      .setProtectedHeader({ typ: "dpop+jwt", alg: "ES256", jwk })
      .setIssuedAt()
      .setJti("a-fresh-proof-identifier")
      .sign(privateKey);
    const request = new Request(
      "https://api.aviation-lounge.com/api/v1/test?ignored=true",
      { method: "POST", headers: { DPoP: proof } },
    );

    await expect(
      verifyDpopProof(request, await dpopThumbprint(jwk as never), accessToken),
    ).resolves.toBeUndefined();
    expect(mocks.set).toHaveBeenCalledWith(
      expect.stringMatching(/^avl:dpop:replay:v1:/),
      "1",
      { NX: true, EX: 120 },
    );
  });

  it("uses the configured public API origin behind a reverse proxy", async () => {
    const { privateKey, publicKey } = await generateKeyPair("ES256");
    const jwk = await exportJWK(publicKey);
    const proof = await new SignJWT({
      htm: "POST",
      htu: "https://api.aviation-lounge.com/api/v1/avlpilot/auth/login",
    })
      .setProtectedHeader({ typ: "dpop+jwt", alg: "ES256", jwk })
      .setIssuedAt()
      .setJti("reverse-proxy-proof-identifier")
      .sign(privateKey);

    await expect(
      verifyDpopProof(
        new Request(
          "http://avl-network-prod-app-1:3000/api/v1/avlpilot/auth/login",
          { method: "POST", headers: { DPoP: proof } },
        ),
        await dpopThumbprint(jwk as never),
      ),
    ).resolves.toBeUndefined();
  });

  it("accepts proofs issued a few seconds ahead of the server clock", async () => {
    const { privateKey, publicKey } = await generateKeyPair("ES256");
    const jwk = await exportJWK(publicKey);
    const proof = await new SignJWT({
      htm: "POST",
      htu: "https://api.aviation-lounge.com/api/v1/avlpilot/auth/login",
    })
      .setProtectedHeader({ typ: "dpop+jwt", alg: "ES256", jwk })
      .setIssuedAt(Math.floor(Date.now() / 1000) + 7)
      .setJti("future-iat-proof-identifier")
      .sign(privateKey);

    await expect(
      verifyDpopProof(
        new Request(
          "http://avl-network-prod-app-1:3000/api/v1/avlpilot/auth/login",
          { method: "POST", headers: { DPoP: proof } },
        ),
        await dpopThumbprint(jwk as never),
      ),
    ).resolves.toBeUndefined();
  });

  it("rejects a repeated proof identifier", async () => {
    const { privateKey, publicKey } = await generateKeyPair("ES256");
    const jwk = await exportJWK(publicKey);
    const proof = await new SignJWT({
      htm: "GET",
      htu: "https://api.aviation-lounge.com/api/v1/test",
    })
      .setProtectedHeader({ typ: "dpop+jwt", alg: "ES256", jwk })
      .setIssuedAt()
      .setJti("replayed-proof-identifier")
      .sign(privateKey);
    mocks.set.mockResolvedValue(null);

    await expect(
      verifyDpopProof(
        new Request("https://api.aviation-lounge.com/api/v1/test", {
          headers: { DPoP: proof },
        }),
        await calculateJwkThumbprint(jwk),
      ),
    ).rejects.toMatchObject({ status: 401 });
  });

  it("fails closed when replay storage is unavailable", async () => {
    const { privateKey, publicKey } = await generateKeyPair("ES256");
    const jwk = await exportJWK(publicKey);
    const proof = await new SignJWT({
      htm: "GET",
      htu: "https://api.aviation-lounge.com/api/v1/test",
    })
      .setProtectedHeader({ typ: "dpop+jwt", alg: "ES256", jwk })
      .setIssuedAt()
      .setJti("redis-outage-proof-identifier")
      .sign(privateKey);
    mocks.set.mockRejectedValueOnce(new Error("Redis unavailable"));

    await expect(
      verifyDpopProof(
        new Request("https://api.aviation-lounge.com/api/v1/test", {
          headers: { DPoP: proof },
        }),
        await calculateJwkThumbprint(jwk),
      ),
    ).rejects.toMatchObject({
      status: 503,
      extensions: { code: "SECURITY_SERVICE_UNAVAILABLE" },
    });
  });
});
