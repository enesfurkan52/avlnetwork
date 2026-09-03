import { SESSION_STALE_SECONDS, type PositionPayload } from "../protocol";
import { haversineNm } from "../interest";

/** Ground floor so taxiway chats still work at low AGL. */
export const RADIO_RANGE_FLOOR_NM = 8;
/** Hard cap so same-frequency continents never couple. */
export const RADIO_RANGE_CAP_NM = 200;

/**
 * Approximate VHF radio-horizon range in NM from two altitudes (feet MSL).
 * Classic rule of thumb: 1.23 * (√h1 + √h2) with h in feet.
 */
export function radioHorizonNm(
  altitudeFeetA: number,
  altitudeFeetB: number,
): number {
  const heightA = Math.max(0, altitudeFeetA);
  const heightB = Math.max(0, altitudeFeetB);
  const horizon = 1.23 * (Math.sqrt(heightA) + Math.sqrt(heightB));
  return Math.min(RADIO_RANGE_CAP_NM, Math.max(RADIO_RANGE_FLOOR_NM, horizon));
}

export function isPositionFresh(
  lastUpdateTimestamp: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!lastUpdateTimestamp) return false;
  const ageMs = nowMs - Date.parse(lastUpdateTimestamp);
  return (
    Number.isFinite(ageMs) &&
    ageMs >= 0 &&
    ageMs <= SESSION_STALE_SECONDS * 1_000
  );
}

export function isWithinRadioRange(
  sender: PositionPayload,
  receiver: PositionPayload,
): boolean {
  const distance = haversineNm(sender, receiver);
  const maxRange = radioHorizonNm(sender.altitudeFeet, receiver.altitudeFeet);
  return distance <= maxRange;
}
