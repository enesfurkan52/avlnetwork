/**
 * Derive a 3-letter airline ICAO from a callsign when the filed plan omitted
 * airlineIcao. Matches THY123 / DLH82GD / PGT651 / SAS2A. Tail-number
 * callsigns (N172SP, VPBBZ) return null.
 */
export function deriveAirlineIcaoFromCallsign(
  callsign: string | null | undefined,
): string | null {
  const token = (callsign ?? "").trim().toUpperCase();
  const match = /^([A-Z]{3})\d/.exec(token);
  return match?.[1] ?? null;
}

/** Prefer explicit airline; otherwise derive from callsign. */
export function resolveAirlineIcao(
  airlineIcao: string | null | undefined,
  callsign: string | null | undefined,
): string | null {
  const explicit = airlineIcao?.trim().toUpperCase() || null;
  if (explicit && /^[A-Z]{3}$/.test(explicit)) return explicit;
  return deriveAirlineIcaoFromCallsign(callsign);
}
