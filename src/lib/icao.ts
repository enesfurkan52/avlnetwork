const ICAO_PATTERN = /^[A-Z0-9]{4}$/;

export function normalizeIcaoValue(value: string): string | null {
  const icao = value.trim().toUpperCase();
  return ICAO_PATTERN.test(icao) ? icao : null;
}

export function isIcao(value: string): boolean {
  return normalizeIcaoValue(value) !== null;
}
