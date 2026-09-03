import { z } from "zod";

export const PROTOCOL_VERSION = 1 as const;
export const HEARTBEAT_INTERVAL_SECONDS = 10;
export const SESSION_STALE_SECONDS = 30;
export const MAX_MESSAGE_BYTES = 32 * 1024;
export const MAX_TRUSTED_CLIENT_CLOCK_SKEW_MS = 30_000;

export function normalizeRealtimeSourceTimestamp(
  clientTimestamp: string,
  serverReceivedAtMilliseconds: number,
): { timestamp: string; clockSkewed: boolean } {
  const parsed = Date.parse(clientTimestamp);
  const clockSkewed =
    !Number.isFinite(parsed) ||
    Math.abs(parsed - serverReceivedAtMilliseconds) >
      MAX_TRUSTED_CLIENT_CLOCK_SKEW_MS;
  return {
    timestamp: clockSkewed
      ? new Date(serverReceivedAtMilliseconds).toISOString()
      : clientTimestamp,
    clockSkewed,
  };
}

const envelopeBase = z.object({
  protocolVersion: z.literal(PROTOCOL_VERSION),
  messageType: z.string().min(1).max(64),
  sessionId: z.string().uuid().nullable(),
  sequence: z.number().int().nonnegative(),
  timestamp: z.iso.datetime({ offset: true }),
  payload: z.unknown(),
});

export const authenticateMessageSchema = envelopeBase.extend({
  messageType: z.literal("authenticate"),
  payload: z.object({
    ticket: z.string().min(32).max(256),
    clientVersion: z.string().trim().min(1).max(32).optional(),
  }),
});

export const positionPayloadSchema = z.object({
  positionSequence: z.number().int().positive().optional(),
  sourceMonotonicMs: z.number().finite().nonnegative().optional(),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  altitudeFeet: z.number().finite().min(-1_500).max(100_000),
  altitudeAglFeet: z.number().finite().min(0).max(100_000).nullish(),
  rudderDeflectionPercent: z.number().finite().min(-100).max(100).nullish(),
  noseWheelSteeringPercent: z.number().finite().min(-100).max(100).nullish(),
  groundSpeedKts: z.number().finite().min(0).max(1_500),
  trueAirspeedKts: z.number().finite().min(0).max(1_500),
  headingDeg: z.number().finite().min(0).lt(360),
  pitchDeg: z.number().finite().min(-90).max(90),
  bankDeg: z.number().finite().min(-180).max(180),
  verticalSpeedFpm: z.number().finite().min(-20_000).max(20_000),
  onGround: z.boolean(),
});

export const aircraftStatePayloadSchema = z.object({
  gearPositionPercent: z.number().finite().min(0).max(100),
  gearHandleDown: z.boolean().optional(),
  flapsPositionPercent: z.number().finite().min(0).max(100),
  spoilersPositionPercent: z.number().finite().min(0).max(100),
  landingLights: z.boolean(),
  taxiLights: z.boolean(),
  navigationLights: z.boolean(),
  beaconLights: z.boolean(),
  strobeLights: z.boolean(),
  engineCombustion: z.array(z.boolean()).max(8),
});

export const transmitRadioSchema = z.enum(["com1", "com2", "none"]);

export const radioStatePayloadSchema = z.object({
  com1ActiveMhz: z.number().finite().min(118).max(137),
  com1StandbyMhz: z.number().finite().min(118).max(137),
  com2ActiveMhz: z.number().finite().min(118).max(137),
  com2StandbyMhz: z.number().finite().min(118).max(137),
  squawk: z.string().regex(/^[0-7]{4}$/),
  transponderMode: z.enum([
    "off",
    "standby",
    "test",
    "xpdr",
    "alt",
    "taOnly",
    "taRa",
    "unknown",
  ]),
  // Additive chat fields: older clients omit them; chat send requires them.
  com1Receive: z.boolean().optional(),
  com2Receive: z.boolean().optional(),
  transmitRadio: transmitRadioSchema.optional(),
});

export const CHAT_MAX_TEXT_CODE_POINTS = 280;

export const chatTextSchema = z
  .string()
  .transform((value) => value.normalize("NFC"))
  .refine(
    (value) => [...value].length <= CHAT_MAX_TEXT_CODE_POINTS,
    `Text must be at most ${CHAT_MAX_TEXT_CODE_POINTS} characters.`,
  )
  .refine((value) => value.trim().length > 0, "Text must not be empty.")
  .refine(
    (value) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value),
    "Text contains invalid control characters.",
  );

export const chatFrequencySendPayloadSchema = z.object({
  clientMessageId: z.string().uuid(),
  text: chatTextSchema,
});

export const chatDmSendPayloadSchema = z
  .object({
    clientMessageId: z.string().uuid(),
    targetNetworkSessionId: z.string().uuid().optional(),
    conversationId: z.string().uuid().optional(),
    text: chatTextSchema,
  })
  .refine(
    (value) =>
      Boolean(value.targetNetworkSessionId) !== Boolean(value.conversationId),
    "Exactly one direct-message target is required.",
  );

export const chatDmConversationsRequestPayloadSchema = z.object({
  requestId: z.string().uuid(),
  cursor: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(50).default(50),
});

export const chatDmHistoryRequestPayloadSchema = z.object({
  requestId: z.string().uuid(),
  conversationId: z.string().uuid(),
  beforeMessageId: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(50).default(50),
});

export const chatDmMarkReadPayloadSchema = z.object({
  conversationId: z.string().uuid(),
  throughMessageId: z.string().uuid(),
});

export const chatBlockSetPayloadSchema = z
  .object({
    requestId: z.string().uuid(),
    targetNetworkSessionId: z.string().uuid().optional(),
    conversationId: z.string().uuid().optional(),
    blocked: z.boolean(),
  })
  .refine(
    (value) =>
      Boolean(value.targetNetworkSessionId) !== Boolean(value.conversationId),
    "Exactly one block target is required.",
  );

export const chatNearbySubscribePayloadSchema = z.object({
  enabled: z.boolean().optional(),
});

export const clientMessageSchema = z.discriminatedUnion("messageType", [
  envelopeBase.extend({
    messageType: z.literal("position_update"),
    payload: positionPayloadSchema,
  }),
  envelopeBase.extend({
    messageType: z.literal("aircraft_state_update"),
    payload: aircraftStatePayloadSchema,
  }),
  envelopeBase.extend({
    messageType: z.literal("radio_state_update"),
    payload: radioStatePayloadSchema,
  }),
  envelopeBase.extend({
    messageType: z.literal("heartbeat"),
    payload: z.object({}),
  }),
  envelopeBase.extend({
    messageType: z.literal("graceful_disconnect"),
    payload: z.object({ reason: z.string().max(80).optional() }),
  }),
  envelopeBase.extend({
    messageType: z.literal("chat_frequency_send"),
    payload: chatFrequencySendPayloadSchema,
  }),
  envelopeBase.extend({
    messageType: z.literal("chat_dm_send"),
    payload: chatDmSendPayloadSchema,
  }),
  envelopeBase.extend({
    messageType: z.literal("chat_nearby_subscribe"),
    payload: chatNearbySubscribePayloadSchema,
  }),
  envelopeBase.extend({
    messageType: z.literal("chat_dm_conversations_request"),
    payload: chatDmConversationsRequestPayloadSchema,
  }),
  envelopeBase.extend({
    messageType: z.literal("chat_dm_history_request"),
    payload: chatDmHistoryRequestPayloadSchema,
  }),
  envelopeBase.extend({
    messageType: z.literal("chat_dm_mark_read"),
    payload: chatDmMarkReadPayloadSchema,
  }),
  envelopeBase.extend({
    messageType: z.literal("chat_block_set"),
    payload: chatBlockSetPayloadSchema,
  }),
]);

export type PositionPayload = z.infer<typeof positionPayloadSchema>;
export type AircraftStatePayload = z.infer<typeof aircraftStatePayloadSchema>;
export type RadioStatePayload = z.infer<typeof radioStatePayloadSchema>;
export type TransmitRadio = z.infer<typeof transmitRadioSchema>;
export type ChatFrequencySendPayload = z.infer<
  typeof chatFrequencySendPayloadSchema
>;
export type ChatDmSendPayload = z.infer<typeof chatDmSendPayloadSchema>;
export type ChatDmConversationsRequestPayload = z.infer<
  typeof chatDmConversationsRequestPayloadSchema
>;
export type ChatDmHistoryRequestPayload = z.infer<
  typeof chatDmHistoryRequestPayloadSchema
>;
export type ChatDmMarkReadPayload = z.infer<typeof chatDmMarkReadPayloadSchema>;
export type ChatBlockSetPayload = z.infer<typeof chatBlockSetPayloadSchema>;
export type ClientMessage = z.infer<typeof clientMessageSchema>;

/** Normalize COM MHz to integer kHz for exact equality (avoids float drift). */
export function frequencyMhzToKhz(mhz: number): number {
  return Math.round(mhz * 1_000);
}

export function frequencyKhzToMhz(khz: number): number {
  return khz / 1_000;
}

export interface PositionHistoryPoint extends PositionPayload {
  timestamp: string;
}

export interface LiveRoutePoint {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export type WakeCategory = "L" | "M" | "H" | "J";

export interface LiveAircraft {
  connectionId: string;
  networkSessionId: string;
  pilotId: string;
  pilotDisplayName: string;
  callsign: string;
  aircraftIcao: string;
  wakeCategory?: WakeCategory | null;
  airlineIcao: string;
  liveryIdentifier: string;
  registration: string;
  departureIcao: string;
  destinationIcao: string;
  alternateIcao: string;
  flightPlanId: string;
  flightPlanRoute: string;
  simulator: string;
  onlineSince: string;
  connectionStatus: "connected";
  lastUpdateTimestamp: string;
  positionSequence: number;
  sourceTimestamp: string;
  serverReceivedAtUtc: string;
  position: PositionPayload;
  positionHistory?: readonly PositionHistoryPoint[];
  routeWaypoints?: readonly LiveRoutePoint[];
  aircraftState: AircraftStatePayload | null;
  radioState: RadioStatePayload | null;
}

export function serverMessage(
  messageType: string,
  sessionId: string | null,
  sequence: number,
  payload: unknown,
) {
  return JSON.stringify({
    protocolVersion: PROTOCOL_VERSION,
    messageType,
    sessionId,
    sequence,
    timestamp: new Date().toISOString(),
    payload,
  });
}
