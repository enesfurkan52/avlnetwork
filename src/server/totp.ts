import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function encodeBase32(value: Uint8Array): string {
  let bits = 0;
  let buffer = 0;
  let result = "";
  for (const byte of value) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result += BASE32_ALPHABET[(buffer >>> bits) & 31];
    }
  }
  if (bits > 0) result += BASE32_ALPHABET[(buffer << (5 - bits)) & 31];
  return result;
}

export function generateTotpCode(
  secret: Uint8Array,
  counter: bigint,
  digits = 6,
): string {
  const counterBytes = Buffer.alloc(8);
  counterBytes.writeBigUInt64BE(counter);
  const digest = createHmac("sha1", Buffer.from(secret))
    .update(counterBytes)
    .digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    ((digest[offset + 1]! & 0xff) << 16) |
    ((digest[offset + 2]! & 0xff) << 8) |
    (digest[offset + 3]! & 0xff);
  return (binary % 10 ** digits).toString().padStart(digits, "0");
}

export function normalizeTotpCode(value: string): string | null {
  const normalized = value.replace(/[\s-]/g, "");
  return /^\d{6}$/.test(normalized) ? normalized : null;
}

export function normalizeRecoveryCode(value: string): string | null {
  const normalized = value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return /^[A-Z0-9]{12}$/.test(normalized) ? normalized : null;
}

export function findMatchingTotpCounter(
  secret: Uint8Array,
  code: string,
  nowMs = Date.now(),
  window = 1,
): bigint | null {
  const normalized = normalizeTotpCode(code);
  if (!normalized) return null;
  const supplied = Buffer.from(normalized, "ascii");
  const current = BigInt(Math.floor(nowMs / 30_000));
  for (let delta = -window; delta <= window; delta += 1) {
    const counter = current + BigInt(delta);
    if (counter < BigInt(0)) continue;
    const expected = Buffer.from(generateTotpCode(secret, counter), "ascii");
    if (timingSafeEqual(supplied, expected)) return counter;
  }
  return null;
}
