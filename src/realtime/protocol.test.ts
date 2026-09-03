import { describe, expect, it } from "vitest";

import {
  aircraftStatePayloadSchema,
  authenticateMessageSchema,
  clientMessageSchema,
  frequencyKhzToMhz,
  frequencyMhzToKhz,
  MAX_TRUSTED_CLIENT_CLOCK_SKEW_MS,
  normalizeRealtimeSourceTimestamp,
  positionPayloadSchema,
  radioStatePayloadSchema,
} from "./protocol";

describe("realtime protocol v1", () => {
  it("keeps radar authentication compatible while accepting an AVLpilot version", () => {
    const envelope = {
      protocolVersion: 1,
      messageType: "authenticate",
      sessionId: null,
      sequence: 0,
      timestamp: new Date().toISOString(),
    };
    expect(
      authenticateMessageSchema.safeParse({
        ...envelope,
        payload: { ticket: "x".repeat(32) },
      }).success,
    ).toBe(true);
    expect(
      authenticateMessageSchema.safeParse({
        ...envelope,
        payload: { ticket: "x".repeat(32), clientVersion: "1.1.0" },
      }).success,
    ).toBe(true);
  });

  it("accepts a finite position and rejects out-of-range or non-finite values", () => {
    const position = {
      positionSequence: 42,
      latitude: 41.275,
      longitude: 28.751,
      altitudeFeet: 12_000,
      groundSpeedKts: 310,
      trueAirspeedKts: 330,
      headingDeg: 270,
      pitchDeg: 2,
      bankDeg: -5,
      verticalSpeedFpm: 1_200,
      onGround: false,
    };
    expect(positionPayloadSchema.safeParse(position).success).toBe(true);
    expect(positionPayloadSchema.parse(position).positionSequence).toBe(42);
    expect(
      positionPayloadSchema.parse({ ...position, altitudeAglFeet: 1_250 })
        .altitudeAglFeet,
    ).toBe(1_250);
    expect(
      positionPayloadSchema.parse({
        ...position,
        sourceMonotonicMs: 12_345.5,
        rudderDeflectionPercent: 22.5,
        noseWheelSteeringPercent: -18,
      }).sourceMonotonicMs,
    ).toBe(12_345.5);
    expect(
      positionPayloadSchema.parse({
        ...position,
        rudderDeflectionPercent: 22.5,
        noseWheelSteeringPercent: -18,
      }).noseWheelSteeringPercent,
    ).toBe(-18);
    expect(
      positionPayloadSchema.safeParse({ ...position, latitude: 91 }).success,
    ).toBe(false);
    expect(
      positionPayloadSchema.safeParse({
        ...position,
        groundSpeedKts: Number.NaN,
      }).success,
    ).toBe(false);
    expect(
      positionPayloadSchema.safeParse({
        ...position,
        sourceMonotonicMs: -1,
      }).success,
    ).toBe(false);
    expect(
      positionPayloadSchema.safeParse({
        ...position,
        altitudeAglFeet: 100_001,
      }).success,
    ).toBe(false);
    expect(
      positionPayloadSchema.safeParse({
        ...position,
        rudderDeflectionPercent: 101,
      }).success,
    ).toBe(false);
  });

  it("validates aircraft and radio state without accepting arbitrary fields", () => {
    expect(
      aircraftStatePayloadSchema.safeParse({
        gearPositionPercent: 0,
        flapsPositionPercent: 10,
        spoilersPositionPercent: 0,
        landingLights: true,
        taxiLights: false,
        navigationLights: true,
        beaconLights: true,
        strobeLights: true,
        engineCombustion: [true, true],
      }).success,
    ).toBe(true);
    expect(
      radioStatePayloadSchema.safeParse({
        com1ActiveMhz: 122.8,
        com1StandbyMhz: 121.5,
        com2ActiveMhz: 123.45,
        com2StandbyMhz: 118,
        squawk: "7000",
        transponderMode: "alt",
      }).success,
    ).toBe(true);
    expect(
      radioStatePayloadSchema.safeParse({
        com1ActiveMhz: 122.8,
        com1StandbyMhz: 121.5,
        com2ActiveMhz: 123.45,
        com2StandbyMhz: 118,
        squawk: "7000",
        transponderMode: "alt",
        com1Receive: true,
        com2Receive: false,
        transmitRadio: "com1",
      }).success,
    ).toBe(true);
  });

  it("accepts chat send envelopes and rejects empty or oversized text", () => {
    const envelope = {
      protocolVersion: 1 as const,
      sessionId: "f0121f1c-d4cd-4c54-a0dc-1bbde45e94ca",
      sequence: 9,
      timestamp: new Date().toISOString(),
    };
    expect(
      clientMessageSchema.safeParse({
        ...envelope,
        messageType: "chat_frequency_send",
        payload: {
          clientMessageId: "a0121f1c-d4cd-4c54-a0dc-1bbde45e94ca",
          text: "Hello frequency",
        },
      }).success,
    ).toBe(true);
    expect(
      clientMessageSchema.safeParse({
        ...envelope,
        messageType: "chat_dm_send",
        payload: {
          clientMessageId: "b1121f1c-d4cd-4c54-a0dc-1bbde45e94ca",
          conversationId: "c1121f1c-d4cd-4c54-a0dc-1bbde45e94ca",
          text: "Private history reply",
        },
      }).success,
    ).toBe(true);
    expect(
      clientMessageSchema.safeParse({
        ...envelope,
        messageType: "chat_dm_send",
        payload: {
          clientMessageId: "b2121f1c-d4cd-4c54-a0dc-1bbde45e94ca",
          targetNetworkSessionId: "c2121f1c-d4cd-4c54-a0dc-1bbde45e94ca",
          conversationId: "c3121f1c-d4cd-4c54-a0dc-1bbde45e94ca",
          text: "Ambiguous target",
        },
      }).success,
    ).toBe(false);
    expect(
      clientMessageSchema.safeParse({
        ...envelope,
        messageType: "chat_dm_send",
        payload: {
          clientMessageId: "b0121f1c-d4cd-4c54-a0dc-1bbde45e94ca",
          targetNetworkSessionId: "c0121f1c-d4cd-4c54-a0dc-1bbde45e94ca",
          text: "Private hello",
        },
      }).success,
    ).toBe(true);
    expect(
      clientMessageSchema.safeParse({
        ...envelope,
        messageType: "chat_frequency_send",
        payload: {
          clientMessageId: "d0121f1c-d4cd-4c54-a0dc-1bbde45e94ca",
          text: "   ",
        },
      }).success,
    ).toBe(false);
    expect(
      clientMessageSchema.safeParse({
        ...envelope,
        messageType: "chat_frequency_send",
        payload: {
          clientMessageId: "e0121f1c-d4cd-4c54-a0dc-1bbde45e94ca",
          text: "x".repeat(281),
        },
      }).success,
    ).toBe(false);
  });

  it("validates bounded DM history, read, and block requests", () => {
    const envelope = {
      protocolVersion: 1 as const,
      sessionId: "f0121f1c-d4cd-4c54-a0dc-1bbde45e94ca",
      sequence: 10,
      timestamp: new Date().toISOString(),
    };
    const requestId = "a0121f1c-d4cd-4c54-a0dc-1bbde45e94ca";
    const conversationId = "b0121f1c-d4cd-4c54-a0dc-1bbde45e94ca";
    expect(
      clientMessageSchema.safeParse({
        ...envelope,
        messageType: "chat_dm_conversations_request",
        payload: { requestId, limit: 50 },
      }).success,
    ).toBe(true);
    expect(
      clientMessageSchema.safeParse({
        ...envelope,
        messageType: "chat_dm_history_request",
        payload: { requestId, conversationId, limit: 51 },
      }).success,
    ).toBe(false);
    expect(
      clientMessageSchema.safeParse({
        ...envelope,
        messageType: "chat_dm_mark_read",
        payload: { conversationId, throughMessageId: requestId },
      }).success,
    ).toBe(true);
    expect(
      clientMessageSchema.safeParse({
        ...envelope,
        messageType: "chat_block_set",
        payload: { requestId, conversationId, blocked: true },
      }).success,
    ).toBe(true);
  });

  it("normalizes frequencies to integer kilohertz", () => {
    expect(frequencyMhzToKhz(122.8)).toBe(122_800);
    expect(frequencyMhzToKhz(122.8000001)).toBe(122_800);
    expect(frequencyKhzToMhz(122_800)).toBe(122.8);
  });

  it("requires the versioned envelope and exact session identifier", () => {
    expect(
      clientMessageSchema.safeParse({
        protocolVersion: 1,
        messageType: "heartbeat",
        sessionId: "f0121f1c-d4cd-4c54-a0dc-1bbde45e94ca",
        sequence: 4,
        timestamp: new Date().toISOString(),
        payload: {},
      }).success,
    ).toBe(true);
  });

  it("preserves nearby source time and clamps stale or future client clocks", () => {
    const receivedAt = Date.parse("2026-08-09T12:00:00.000Z");
    const nearby = new Date(
      receivedAt - MAX_TRUSTED_CLIENT_CLOCK_SKEW_MS,
    ).toISOString();
    expect(normalizeRealtimeSourceTimestamp(nearby, receivedAt)).toEqual({
      timestamp: nearby,
      clockSkewed: false,
    });

    for (const timestamp of [
      new Date(receivedAt - 24 * 60 * 60 * 1_000).toISOString(),
      new Date(receivedAt + 24 * 60 * 60 * 1_000).toISOString(),
      "not-a-time",
    ]) {
      expect(normalizeRealtimeSourceTimestamp(timestamp, receivedAt)).toEqual({
        timestamp: "2026-08-09T12:00:00.000Z",
        clockSkewed: true,
      });
    }
  });
});
