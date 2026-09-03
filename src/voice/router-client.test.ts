// @vitest-environment node

import { describe, expect, it } from "vitest";

import { createRegisterEndpointRequest } from "./router-client";

describe("voice router protobuf mapping", () => {
  it("maps the LiveKit URL to proto-loader's lower-case-k field", () => {
    const request = createRegisterEndpointRequest({
      voiceId: "voice-1",
      roomName: "room-1",
      liveKitUrl: "ws://127.0.0.1:7880",
      routerToken: "token",
      ownerId: "owner-1",
      micGain: 1,
      receiveVolume: 1,
      dspIntensity: 0.5,
    });

    expect(request).toMatchObject({
      livekitUrl: "ws://127.0.0.1:7880",
    });
    expect(request).not.toHaveProperty("liveKitUrl");
  });
});
