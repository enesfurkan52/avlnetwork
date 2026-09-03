import { describe, expect, it } from "vitest";

import { evaluateRealtimeClientVersion } from "./client-version";

const policy = {
  minimumVersion: "1.1.0",
  latestVersion: "1.1.0",
  downloadUrl: "https://downloads.aviation-lounge.com/avlpilot/",
};

describe("realtime AVLpilot version authorization", () => {
  it("accepts a current network client", () => {
    expect(
      evaluateRealtimeClientVersion("1.1.0", "1.1.0", policy, true),
    ).toEqual({ accepted: true });
  });

  it("rejects an old network client with the complete update payload", () => {
    expect(
      evaluateRealtimeClientVersion("1.0.9", "1.0.9", policy, true),
    ).toEqual({
      accepted: false,
      messageType: "forced_disconnect",
      payload: {
        code: "CLIENT_UPDATE_REQUIRED",
        minimumVersion: "1.1.0",
        latestVersion: "1.1.0",
        downloadUrl: "https://downloads.aviation-lounge.com/avlpilot/",
        detail: "Install the required AVLpilot update.",
      },
      closeReason: "Client update required",
    });
  });

  it("rejects missing production and malformed payload versions", () => {
    expect(
      evaluateRealtimeClientVersion(undefined, "1.1.0", policy, true),
    ).toMatchObject({
      accepted: false,
      messageType: "forced_disconnect",
      payload: { code: "CLIENT_UPDATE_REQUIRED" },
    });
    expect(
      evaluateRealtimeClientVersion("latest", "1.1.0", policy, true),
    ).toMatchObject({
      accepted: false,
      messageType: "validation_error",
      payload: { code: "INVALID_CLIENT_VERSION" },
    });
  });

  it("rejects a payload/session mismatch", () => {
    expect(
      evaluateRealtimeClientVersion("1.1.1", "1.1.0", policy, true),
    ).toMatchObject({
      accepted: false,
      payload: { code: "CLIENT_VERSION_MISMATCH" },
    });
  });

  it("uses the authenticated session version for the local missing-version fallback", () => {
    expect(
      evaluateRealtimeClientVersion(undefined, "1.1.0", policy, false),
    ).toEqual({ accepted: true });
  });
});
