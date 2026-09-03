// @vitest-environment node

import { beforeAll, describe, expect, it } from "vitest";
import { SignJWT } from "jose";

import {
  createAccessToken,
  createOpaqueToken,
  formatPilotId,
  hashPassword,
  hashSecret,
  passwordMatches,
  verifyAccessToken,
} from "./security";

beforeAll(() => {
  process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
  process.env.AUTH_ACCESS_TOKEN_SECRET =
    "test-access-secret-that-is-longer-than-32-characters";
  process.env.AUTH_TOKEN_HASH_SECRET =
    "test-token-secret-that-is-different-and-long-enough";
  process.env.AUTH_ACCESS_TOKEN_PREVIOUS_SECRET =
    "previous-access-secret-that-is-longer-than-32-characters";
  process.env.AUTH_ISSUER = "avl-network-test";
  process.env.APP_URL = "http://localhost:3000";
  process.env.MAIL_TRANSPORT = "development";
});

describe("authentication security primitives", () => {
  it("formats permanent pilot numbers with a four-digit minimum", () => {
    expect(formatPilotId(1042)).toBe("AVL1042");
    expect(formatPilotId(10_000)).toBe("AVL10000");
  });

  it("stores Argon2id hashes and verifies without preserving the password", async () => {
    const password = "Flightdeck2026!";
    const digest = await hashPassword(password);
    expect(digest).toMatch(/^\$argon2id\$/);
    expect(digest).not.toContain(password);
    await expect(passwordMatches(digest, password)).resolves.toBe(true);
    await expect(passwordMatches(digest, "Incorrect2026!")).resolves.toBe(
      false,
    );
  });

  it("creates high-entropy opaque tokens and stable keyed hashes", () => {
    const token = createOpaqueToken();
    expect(token.length).toBeGreaterThanOrEqual(43);
    expect(hashSecret(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashSecret(token)).toBe(hashSecret(token));
  });

  it("signs short-lived audience-bound access tokens", async () => {
    const token = await createAccessToken({
      userId: "usr_test",
      sessionId: "9d48f3a1-5c0d-4df0-8633-f1eb0a61f683",
      pilotId: "AVL1042",
      audience: "avlpilot",
    });
    await expect(verifyAccessToken(token, ["avlpilot"])).resolves.toMatchObject(
      {
        userId: "usr_test",
        pilotId: "AVL1042",
        audience: "avlpilot",
      },
    );
    await expect(verifyAccessToken(token, ["web"])).rejects.toThrow();
  });

  it("accepts no-kid tokens from the immediately previous rotation key", async () => {
    const token = await new SignJWT({
      sid: "9d48f3a1-5c0d-4df0-8633-f1eb0a61f683",
      pid: "AVL1042",
      typ: "access",
    })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setSubject("usr_test")
      .setIssuer("avl-network-test")
      .setAudience("avlpilot")
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(
        new TextEncoder().encode(
          "previous-access-secret-that-is-longer-than-32-characters",
        ),
      );
    await expect(verifyAccessToken(token, ["avlpilot"])).resolves.toMatchObject(
      {
        userId: "usr_test",
        audience: "avlpilot",
      },
    );
  });
});
