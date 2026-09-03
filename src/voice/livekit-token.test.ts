// @vitest-environment node

import { decodeJwt } from "jose";
import { beforeEach, describe, expect, it } from "vitest";

import {
  issueLiveKitParticipantToken,
  issueLiveKitRouterToken,
} from "./livekit-token";

describe("LiveKit voice grants", () => {
  beforeEach(() => {
    process.env.VOICE_ENABLED = "true";
    process.env.VOICE_TICKET_HASH_SECRET = "t".repeat(32);
    process.env.LIVEKIT_API_KEY = "avl-key";
    process.env.LIVEKIT_API_SECRET = "s".repeat(32);
    process.env.VOICE_ROUTER_CA_PATH = "ca.pem";
    process.env.VOICE_ROUTER_CLIENT_CERT_PATH = "client.pem";
    process.env.VOICE_ROUTER_CLIENT_KEY_PATH = "client.key";
  });

  it.each([
    ["pilot", issueLiveKitParticipantToken],
    ["router", issueLiveKitRouterToken],
  ] as const)(
    "issues a short-lived private-room %s grant",
    async (role, issue) => {
      const result = await issue("opaque-id", "voice-private-room");
      const claims = decodeJwt(result.token);
      expect(claims.iss).toBe("avl-key");
      expect(claims.sub).toBe(`${role}-opaque-id`);
      expect((claims.exp ?? 0) - (claims.iat ?? 0)).toBe(300);
      expect(claims.video).toEqual({
        roomJoin: true,
        room: "voice-private-room",
        canPublish: true,
        canPublishSources: ["microphone"],
        canSubscribe: true,
        canPublishData: false,
        canUpdateOwnMetadata: false,
      });
    },
  );
});
