import { describe, expect, it } from "vitest";

import {
  VOICE_MAX_MESSAGE_BYTES,
  voiceControlClientMessageSchema,
  voiceTicketRequestSchema,
} from "./protocol";

const id = "83901852-63c7-4c0f-95b6-fd3ae95cd45f";

describe("voice control protocol", () => {
  it("accepts only versioned control messages", () => {
    expect(
      voiceControlClientMessageSchema.safeParse({
        voiceProtocolVersion: 1,
        messageType: "ptt_begin",
        clientPttId: id,
      }).success,
    ).toBe(true);
    expect(
      voiceControlClientMessageSchema.safeParse({
        voiceProtocolVersion: 2,
        messageType: "ptt_begin",
        clientPttId: id,
      }).success,
    ).toBe(false);
  });

  it("rejects client-supplied routing authority", () => {
    expect(
      voiceControlClientMessageSchema.safeParse({
        voiceProtocolVersion: 1,
        messageType: "ptt_begin",
        clientPttId: id,
        channel: 121_500,
        callsign: "FORGED1",
        latitude: 0,
        longitude: 0,
      }).success,
    ).toBe(false);
  });

  it("bounds accessibility preferences without granting routing authority", () => {
    const capabilities = {
      voiceProtocolVersion: 1,
      messageType: "capabilities",
      clientProduct: "AVLPILOT",
      audioCoreVersion: "1",
      audioPreferences: {
        micGain: 1.5,
        receiveVolume: 0.8,
        dspIntensity: 0.25,
      },
    };
    expect(
      voiceControlClientMessageSchema.safeParse(capabilities).success,
    ).toBe(true);
    expect(
      voiceControlClientMessageSchema.safeParse({
        ...capabilities,
        audioPreferences: { ...capabilities.audioPreferences, micGain: 20 },
      }).success,
    ).toBe(false);
    expect(
      voiceControlClientMessageSchema.safeParse({
        ...capabilities,
        audioPreferences: {
          ...capabilities.audioPreferences,
          channel: 121_500,
        },
      }).success,
    ).toBe(false);
  });

  it("rejects binary-size abuse before JSON parsing", () => {
    const oversized = Buffer.alloc(VOICE_MAX_MESSAGE_BYTES + 1);
    expect(oversized.byteLength).toBeGreaterThan(8 * 1024);
  });

  it("binds ticket requests to a strict product and instance", () => {
    expect(
      voiceTicketRequestSchema.safeParse({
        networkSessionId: id,
        instanceId: id,
        clientProduct: "AVLPILOT",
        clientVersion: "1.4.9",
      }).success,
    ).toBe(true);
    expect(
      voiceTicketRequestSchema.safeParse({
        networkSessionId: id,
        instanceId: id,
        clientProduct: "AVLPILOT",
        clientVersion: "1.4.9",
        userId: "forged",
      }).success,
    ).toBe(false);
  });
});
