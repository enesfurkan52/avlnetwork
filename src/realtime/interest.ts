import type { RealtimeConfig } from "./config";
import type { PositionPayload } from "./protocol";

export type InterestTier = "near" | "medium" | "far";

export function haversineNm(
  left: Pick<PositionPayload, "latitude" | "longitude">,
  right: Pick<PositionPayload, "latitude" | "longitude">,
): number {
  const radians = Math.PI / 180;
  const deltaLatitude = (right.latitude - left.latitude) * radians;
  const deltaLongitude = (right.longitude - left.longitude) * radians;
  const value =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(left.latitude * radians) *
      Math.cos(right.latitude * radians) *
      Math.sin(deltaLongitude / 2) ** 2;
  return (
    3440.065 *
    2 *
    Math.atan2(Math.sqrt(value), Math.sqrt(Math.max(0, 1 - value)))
  );
}

export function interestTier(
  distanceNm: number,
  previous: InterestTier | null,
  config: RealtimeConfig,
): InterestTier | null {
  const hysteresis = config.hysteresisNm;

  if (previous === "near" && distanceNm <= config.nearRadiusNm + hysteresis)
    return "near";
  if (previous === "medium") {
    if (distanceNm < config.nearRadiusNm - hysteresis) return "near";
    if (distanceNm <= config.mediumRadiusNm + hysteresis) return "medium";
  }
  if (previous === "far") {
    if (distanceNm < config.mediumRadiusNm - hysteresis) {
      return distanceNm < config.nearRadiusNm - hysteresis ? "near" : "medium";
    }
    if (distanceNm <= config.farRadiusNm + hysteresis) return "far";
  }

  if (distanceNm <= config.nearRadiusNm) return "near";
  if (distanceNm <= config.mediumRadiusNm) return "medium";
  if (distanceNm <= config.farRadiusNm) return "far";
  return null;
}

export function tierIntervalMs(
  tier: InterestTier,
  config: RealtimeConfig,
): number {
  if (tier === "near") return config.nearIntervalMs;
  if (tier === "medium") return config.mediumIntervalMs;
  return config.farIntervalMs;
}
