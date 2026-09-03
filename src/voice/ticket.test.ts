import { beforeEach, describe, expect, it, vi } from "vitest";

const redis = {
  set: vi.fn(),
  sendCommand: vi.fn(),
};

vi.mock("@/realtime/network-state", () => ({
  getRedis: vi.fn(async () => redis),
}));

import { consumeVoiceTicket, issueVoiceTicket } from "./ticket";

const record = {
  userId: "internal-user",
  authSessionId: "auth-session",
  networkSessionId: "network-session",
  clientInstanceHash: "instance-hash",
  clientProduct: "AVLPILOT" as const,
  clientVersion: "1.4.9",
};

describe("voice tickets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.VOICE_ENABLED = "true";
    process.env.VOICE_TICKET_HASH_SECRET = "t".repeat(32);
    process.env.LIVEKIT_API_KEY = "key";
    process.env.LIVEKIT_API_SECRET = "s".repeat(32);
    process.env.VOICE_ROUTER_CA_PATH = "ca.pem";
    process.env.VOICE_ROUTER_CLIENT_CERT_PATH = "client.pem";
    process.env.VOICE_ROUTER_CLIENT_KEY_PATH = "client.key";
  });

  it("stores only an HMAC key with a 30 second one-use TTL", async () => {
    const issued = await issueVoiceTicket(record);
    expect(issued.ticket).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(redis.set).toHaveBeenCalledOnce();
    const [key, value, options] = redis.set.mock.calls[0]!;
    expect(key).toMatch(/^avl:voice:ticket:v1:[a-f0-9]{64}$/);
    expect(key).not.toContain(issued.ticket);
    expect(JSON.parse(value)).toMatchObject(record);
    expect(options).toEqual({ EX: 30, NX: true });
  });

  it("consumes tickets atomically with GETDEL", async () => {
    redis.sendCommand.mockResolvedValueOnce(
      JSON.stringify({ ...record, voiceId: "opaque-voice-id" }),
    );
    const consumed = await consumeVoiceTicket("x".repeat(43));
    expect(redis.sendCommand).toHaveBeenCalledWith([
      "GETDEL",
      expect.stringMatching(/^avl:voice:ticket:v1:[a-f0-9]{64}$/),
    ]);
    expect(consumed).toMatchObject({ ...record, voiceId: "opaque-voice-id" });
  });
});
