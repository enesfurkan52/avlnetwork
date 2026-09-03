import { z } from "zod";

const positiveInteger = (fallback: number) =>
  z.coerce.number().int().positive().default(fallback);

const nonnegativeNumber = (fallback: number) =>
  z.coerce.number().finite().nonnegative().default(fallback);

const realtimeConfigSchema = z
  .object({
    uplinkIntervalMs: positiveInteger(100),
    nearRadiusNm: nonnegativeNumber(10),
    mediumRadiusNm: nonnegativeNumber(40),
    farRadiusNm: nonnegativeNumber(100),
    nearIntervalMs: positiveInteger(100),
    mediumIntervalMs: positiveInteger(200),
    farIntervalMs: positiveInteger(1_000),
    hysteresisNm: nonnegativeNumber(2),
    aircraftTtlSeconds: positiveInteger(40),
    maxMessagesPerSecond: positiveInteger(30),
    maxBufferedBytes: positiveInteger(512 * 1024),
    maxBackpressureMs: positiveInteger(10_000),
    maxInboundBacklog: positiveInteger(8),
    reconnectGraceSeconds: positiveInteger(600),
  })
  .superRefine((value, context) => {
    if (!(value.nearRadiusNm < value.mediumRadiusNm)) {
      context.addIssue({
        code: "custom",
        path: ["nearRadiusNm"],
        message: "Near radius must be smaller than medium radius.",
      });
    }
    if (!(value.mediumRadiusNm < value.farRadiusNm)) {
      context.addIssue({
        code: "custom",
        path: ["mediumRadiusNm"],
        message: "Medium radius must be smaller than far radius.",
      });
    }
    if (value.hysteresisNm * 2 >= value.nearRadiusNm) {
      context.addIssue({
        code: "custom",
        path: ["hysteresisNm"],
        message: "AOI hysteresis must be less than half of the near radius.",
      });
    }
  });

export type RealtimeConfig = z.infer<typeof realtimeConfigSchema>;

export function loadRealtimeConfig(
  environment: Readonly<Record<string, string | undefined>> = process.env,
): RealtimeConfig {
  return realtimeConfigSchema.parse({
    uplinkIntervalMs: environment.AVL_REALTIME_UPLINK_INTERVAL_MS,
    nearRadiusNm: environment.AVL_REALTIME_NEAR_RADIUS_NM,
    mediumRadiusNm: environment.AVL_REALTIME_MEDIUM_RADIUS_NM,
    farRadiusNm: environment.AVL_REALTIME_FAR_RADIUS_NM,
    nearIntervalMs: environment.AVL_REALTIME_NEAR_INTERVAL_MS,
    mediumIntervalMs: environment.AVL_REALTIME_MEDIUM_INTERVAL_MS,
    farIntervalMs: environment.AVL_REALTIME_FAR_INTERVAL_MS,
    hysteresisNm: environment.AVL_REALTIME_AOI_HYSTERESIS_NM,
    aircraftTtlSeconds: environment.AVL_REALTIME_AIRCRAFT_TTL_SECONDS,
    maxMessagesPerSecond: environment.AVL_REALTIME_MAX_MESSAGES_PER_SECOND,
    maxBufferedBytes: environment.AVL_REALTIME_MAX_BUFFERED_BYTES,
    maxBackpressureMs: environment.AVL_REALTIME_MAX_BACKPRESSURE_MS,
    maxInboundBacklog: environment.AVL_REALTIME_MAX_INBOUND_BACKLOG,
    reconnectGraceSeconds: environment.AVL_REALTIME_RECONNECT_GRACE_SECONDS,
  });
}

export const realtimeConfig = loadRealtimeConfig();
