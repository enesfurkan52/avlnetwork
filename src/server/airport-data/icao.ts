import { HttpProblem } from "../http";
import { isIcao as isIcaoValue, normalizeIcaoValue } from "@/lib/icao";

export function normalizeIcao(value: string): string {
  const icao = normalizeIcaoValue(value);
  if (!icao) {
    throw new HttpProblem(
      400,
      "Invalid ICAO code",
      "Use a four-character ICAO airport identifier.",
    );
  }
  return icao;
}

export function isIcao(value: string): boolean {
  return isIcaoValue(value);
}
