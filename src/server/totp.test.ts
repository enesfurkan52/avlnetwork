// @vitest-environment node

import { describe, expect, it } from "vitest";

import {
  encodeBase32,
  findMatchingTotpCounter,
  generateTotpCode,
  normalizeRecoveryCode,
  normalizeTotpCode,
} from "./totp";

describe("TOTP authenticator compatibility", () => {
  it("encodes setup secrets using unpadded RFC 4648 base32", () => {
    expect(encodeBase32(Buffer.from("foo", "ascii"))).toBe("MZXW6");
  });

  it("matches the RFC 6238 SHA-1 vector", () => {
    const secret = Buffer.from("12345678901234567890", "ascii");
    expect(generateTotpCode(secret, BigInt(1), 8)).toBe("94287082");
  });

  it("accepts a six-digit code inside the bounded clock window", () => {
    const secret = Buffer.from("AVL Network authenticator test", "utf8");
    const now = 1_800_000_000_000;
    const counter = BigInt(Math.floor(now / 30_000));
    const code = generateTotpCode(secret, counter);
    expect(findMatchingTotpCounter(secret, code, now)).toBe(counter);
    expect(findMatchingTotpCounter(secret, "000000", now)).toBeNull();
  });

  it("normalizes authenticator and one-time recovery codes", () => {
    expect(normalizeTotpCode("123 456")).toBe("123456");
    expect(normalizeTotpCode("12345A")).toBeNull();
    expect(normalizeRecoveryCode("abcd-efgh-1234")).toBe("ABCDEFGH1234");
    expect(normalizeRecoveryCode("too-short")).toBeNull();
  });
});
