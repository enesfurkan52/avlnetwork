import { describe, expect, it } from "vitest";

import {
  canReceiveFrequency,
  normalizeChatText,
  resolveTransmitFrequencyKhz,
} from "./frequency";
import {
  isWithinRadioRange,
  radioHorizonNm,
  RADIO_RANGE_CAP_NM,
} from "./range";
import { canonicalParticipantKey } from "./dm-store";
import { encodeDmDeliverable, type ChatPubSubEvent } from "./handler";

describe("chat radio helpers", () => {
  it("resolves transmit frequency from COM selection", () => {
    const radio = {
      com1ActiveMhz: 122.8,
      com1StandbyMhz: 121.5,
      com2ActiveMhz: 118.7,
      com2StandbyMhz: 119.1,
      squawk: "2000",
      transponderMode: "alt" as const,
      com1Receive: true,
      com2Receive: true,
      transmitRadio: "com1" as const,
    };
    expect(resolveTransmitFrequencyKhz(radio)).toEqual({
      ok: true,
      frequencyKhz: 122_800,
      transmitRadio: "com1",
    });
    expect(
      resolveTransmitFrequencyKhz({ ...radio, transmitRadio: "none" }).ok,
    ).toBe(false);
    expect(resolveTransmitFrequencyKhz(null).ok).toBe(false);
  });

  it("matches receive frequency with kHz equality", () => {
    const radio = {
      com1ActiveMhz: 122.8,
      com1StandbyMhz: 121.5,
      com2ActiveMhz: 118.7,
      com2StandbyMhz: 119.1,
      squawk: "2000",
      transponderMode: "alt" as const,
      com1Receive: true,
      com2Receive: false,
      transmitRadio: "com1" as const,
    };
    expect(canReceiveFrequency(radio, 122_800)).toBe(true);
    expect(canReceiveFrequency(radio, 118_700)).toBe(false);
  });

  it("keeps Turkey and US same-frequency stations out of VHF range", () => {
    const turkey = {
      latitude: 41.275,
      longitude: 28.751,
      altitudeFeet: 3_000,
      groundSpeedKts: 0,
      trueAirspeedKts: 0,
      headingDeg: 0,
      pitchDeg: 0,
      bankDeg: 0,
      verticalSpeedFpm: 0,
      onGround: true,
    };
    const usa = {
      ...turkey,
      latitude: 40.64,
      longitude: -73.78,
      altitudeFeet: 5_000,
    };
    expect(isWithinRadioRange(turkey, usa)).toBe(false);
    expect(radioHorizonNm(35_000, 35_000)).toBeLessThanOrEqual(
      RADIO_RANGE_CAP_NM,
    );
  });

  it("normalizes duplicate chat text", () => {
    expect(normalizeChatText("  Hello   World ")).toBe("hello world");
  });

  it("uses one stable participant key regardless of sender order", () => {
    expect(canonicalParticipantKey("user-b", "user-a")).toBe("user-a:user-b");
    expect(canonicalParticipantKey("user-a", "user-b")).toBe("user-a:user-b");
  });

  it("encodes direction without exposing internal user identifiers", () => {
    const event: Extract<ChatPubSubEvent, { type: "dm_message" }> = {
      type: "dm_message",
      messageId: "message-id",
      clientMessageId: "client-id",
      conversationId: "conversation-id",
      senderSessionId: "sender-session",
      senderUserId: "secret-sender-user",
      fromCallsign: "DLH142",
      fromPilotId: "AVL1001",
      fromDisplayName: "Sender",
      targetNetworkSessionId: "target-session",
      targetUserId: "secret-target-user",
      targetCallsign: "THY42",
      targetPilotId: "AVL1002",
      targetDisplayName: "Target",
      text: "hello",
      serverTimestamp: "2026-08-08T12:00:00.000Z",
    };
    const outgoing = encodeDmDeliverable(event, "sender-session");
    const incoming = encodeDmDeliverable(event, "target-session");
    expect(outgoing.direction).toBe("outgoing");
    expect(outgoing.peerCallsign).toBe("THY42");
    expect(incoming.direction).toBe("incoming");
    expect(incoming.peerCallsign).toBe("DLH142");
    expect(JSON.stringify(outgoing)).not.toContain("secret-");
  });
});
