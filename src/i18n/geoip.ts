import fs from "node:fs/promises";
import net from "node:net";

import maxmind, { type CountryResponse, type Reader } from "maxmind";

let readerPromise: Promise<Reader<CountryResponse> | null> | undefined;
let warningEmitted = false;

function isPublicAddress(address: string) {
  const version = net.isIP(address);
  if (version === 4) {
    const [first = 0, second = 0] = address.split(".").map(Number);
    return !(
      first === 10 ||
      first === 127 ||
      first === 0 ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168) ||
      first >= 224
    );
  }
  if (version === 6) {
    const normalized = address.toLowerCase();
    return !(
      normalized === "::1" ||
      normalized === "::" ||
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("fe8") ||
      normalized.startsWith("fe9") ||
      normalized.startsWith("fea") ||
      normalized.startsWith("feb")
    );
  }
  return false;
}

export function normalizeClientIp(value: string | null) {
  if (!value) return null;
  let candidate = value.trim();
  if (candidate.startsWith("[") && candidate.includes("]"))
    candidate = candidate.slice(1, candidate.indexOf("]"));
  else if (
    candidate.includes(".") &&
    candidate.lastIndexOf(":") > candidate.lastIndexOf(".")
  )
    candidate = candidate.slice(0, candidate.lastIndexOf(":"));
  if (candidate.startsWith("::ffff:")) candidate = candidate.slice(7);
  return isPublicAddress(candidate) ? candidate : null;
}

async function openCountryDatabase() {
  if (!readerPromise) {
    readerPromise = (async () => {
      const path = process.env.GEOIP_DATABASE_PATH;
      if (!path) return null;
      try {
        await fs.access(path);
        return await maxmind.open<CountryResponse>(path);
      } catch (error) {
        if (!warningEmitted) {
          warningEmitted = true;
          console.warn("GeoIP database unavailable; defaulting to English.", {
            error: error instanceof Error ? error.message : "unknown",
          });
        }
        return null;
      }
    })();
  }
  return readerPromise;
}

export async function resolveCountryCode(clientIp: string | null) {
  const address = normalizeClientIp(clientIp);
  if (!address) return null;
  const reader = await openCountryDatabase();
  return reader?.get(address)?.country?.iso_code?.toUpperCase() ?? null;
}
