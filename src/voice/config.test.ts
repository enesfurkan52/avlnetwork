// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vitest";

import { getVoiceConfiguration, requireVoiceConfiguration } from "./config";

function validEnvironment() {
  vi.stubEnv("VOICE_ENABLED", "true");
  vi.stubEnv("VOICE_TICKET_HASH_SECRET", "t".repeat(32));
  vi.stubEnv("LIVEKIT_API_KEY", "avl-key");
  vi.stubEnv("LIVEKIT_API_SECRET", "s".repeat(32));
  vi.stubEnv("VOICE_ROUTER_CA_PATH", "ca.pem");
  vi.stubEnv("VOICE_ROUTER_CLIENT_CERT_PATH", "client.pem");
  vi.stubEnv("VOICE_ROUTER_CLIENT_KEY_PATH", "client.key");
  vi.stubEnv("VOICE_CONTROL_PUBLIC_URL", "wss://api.example/voice-control");
  vi.stubEnv("LIVEKIT_PUBLIC_URL", "wss://voice.example");
  vi.stubEnv("LIVEKIT_ROUTER_URL", "ws://127.0.0.1:7880");
}

describe("voice configuration", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is disabled by default", () => {
    vi.stubEnv("VOICE_ENABLED", "false");
    expect(getVoiceConfiguration().enabled).toBe(false);
  });

  it("rejects incomplete enabled configuration", () => {
    vi.stubEnv("VOICE_ENABLED", "true");
    vi.stubEnv("VOICE_TICKET_HASH_SECRET", "short");
    expect(() => requireVoiceConfiguration()).toThrow();
  });

  it("requires secure public WebSockets in production", () => {
    validEnvironment();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LIVEKIT_PUBLIC_URL", "ws://voice.example");
    expect(() => requireVoiceConfiguration()).toThrow(/wss/);
  });

  it("accepts complete secure production configuration", () => {
    validEnvironment();
    vi.stubEnv("NODE_ENV", "production");
    expect(requireVoiceConfiguration().enabled).toBe(true);
  });

  it("accepts an internal loopback router endpoint in production", () => {
    validEnvironment();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LIVEKIT_ROUTER_URL", "ws://localhost:7880");
    expect(requireVoiceConfiguration().routerLiveKitUrl).toBe(
      "ws://localhost:7880",
    );
  });

  it("rejects an insecure non-loopback router endpoint", () => {
    validEnvironment();
    vi.stubEnv("LIVEKIT_ROUTER_URL", "ws://voice.internal:7880");
    expect(() => requireVoiceConfiguration()).toThrow(/loopback/);
  });
});
