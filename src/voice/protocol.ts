import { z } from "zod";

export const VOICE_PROTOCOL_VERSION = 1 as const;
export const VOICE_MAX_MESSAGE_BYTES = 8 * 1024;
export const voiceClientProductSchema = z.enum(["AVLPILOT", "AVLXPILOT"]);

export const voiceTicketRequestSchema = z
  .object({
    networkSessionId: z.string().uuid(),
    instanceId: z.string().uuid(),
    clientProduct: voiceClientProductSchema,
    clientVersion: z.string().trim().min(1).max(32),
  })
  .strict();

const clientPttIdSchema = z.string().uuid();
const txIdSchema = z.string().uuid();

export const voiceControlClientMessageSchema = z.discriminatedUnion(
  "messageType",
  [
    z
      .object({
        voiceProtocolVersion: z.literal(VOICE_PROTOCOL_VERSION),
        messageType: z.literal("authenticate"),
        ticket: z.string().min(32).max(256),
      })
      .strict(),
    z
      .object({
        voiceProtocolVersion: z.literal(VOICE_PROTOCOL_VERSION),
        messageType: z.literal("capabilities"),
        clientProduct: voiceClientProductSchema,
        audioCoreVersion: z.string().trim().min(1).max(32),
        audioPreferences: z
          .object({
            micGain: z.number().finite().min(0).max(2),
            receiveVolume: z.number().finite().min(0).max(2),
            dspIntensity: z.number().finite().min(0).max(1),
          })
          .strict()
          .optional(),
      })
      .strict(),
    z
      .object({
        voiceProtocolVersion: z.literal(VOICE_PROTOCOL_VERSION),
        messageType: z.literal("heartbeat"),
      })
      .strict(),
    z
      .object({
        voiceProtocolVersion: z.literal(VOICE_PROTOCOL_VERSION),
        messageType: z.literal("ptt_begin"),
        clientPttId: clientPttIdSchema,
      })
      .strict(),
    z
      .object({
        voiceProtocolVersion: z.literal(VOICE_PROTOCOL_VERSION),
        messageType: z.literal("ptt_keepalive"),
        clientPttId: clientPttIdSchema,
        txId: txIdSchema,
      })
      .strict(),
    z
      .object({
        voiceProtocolVersion: z.literal(VOICE_PROTOCOL_VERSION),
        messageType: z.literal("ptt_end"),
        clientPttId: clientPttIdSchema,
        txId: txIdSchema,
      })
      .strict(),
  ],
);

export type VoiceControlClientMessage = z.infer<
  typeof voiceControlClientMessageSchema
>;

export interface VoiceTicketResult {
  voiceControlUrl: string;
  ticket: string;
  ticketExpiresAtUtc: string;
  voiceProtocolVersion: 1;
}
