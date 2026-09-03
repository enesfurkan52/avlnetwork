// @vitest-environment node

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  eval: vi.fn<(...arguments_: unknown[]) => Promise<unknown>>(),
  set: vi.fn<(...arguments_: unknown[]) => Promise<string | null>>(),
  createAudit: vi.fn<(...arguments_: unknown[]) => Promise<unknown>>(),
}));

vi.mock("./redis-client", () => ({
  getServerRedis: async () => ({ eval: mocks.eval, set: mocks.set }),
}));
vi.mock("./db", () => ({
  getDatabase: () => ({ auditLog: { create: mocks.createAudit } }),
}));

import { enforceRateLimit } from "./rate-limit";

beforeAll(() => {
  process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
  process.env.AUTH_ACCESS_TOKEN_SECRET =
    "test-access-secret-that-is-longer-than-32-characters";
  process.env.AUTH_TOKEN_HASH_SECRET =
    "test-token-secret-that-is-different-and-long-enough";
  process.env.NETWORK_TICKET_HASH_SECRET =
    "test-network-ticket-secret-that-is-long-enough";
  process.env.AUTH_ISSUER = "avl-network-test";
  process.env.APP_URL = "https://aviation-lounge.com";
  process.env.MAIL_TRANSPORT = "development";
});

beforeEach(() => {
  mocks.eval.mockResolvedValue([1, 0]);
  mocks.set.mockResolvedValue("OK");
  mocks.createAudit.mockResolvedValue({});
});

describe("Redis token-bucket rate limiting", () => {
  it("allows a request without writing to PostgreSQL", async () => {
    await expect(
      enforceRateLimit("login:ip", "203.0.113.4", 10, 60_000),
    ).resolves.toBeUndefined();
    expect(mocks.createAudit).not.toHaveBeenCalled();
  });

  it("returns Retry-After and samples only the first denial audit", async () => {
    mocks.eval.mockResolvedValue([0, 2_500]);
    await expect(
      enforceRateLimit("login:ip", "203.0.113.4", 10, 60_000),
    ).rejects.toMatchObject({
      status: 429,
      headers: { "Retry-After": "3" },
    });
    expect(mocks.createAudit).toHaveBeenCalledTimes(1);

    mocks.set.mockResolvedValue(null);
    await expect(
      enforceRateLimit("login:ip", "203.0.113.4", 10, 60_000),
    ).rejects.toMatchObject({ status: 429 });
    expect(mocks.createAudit).toHaveBeenCalledTimes(1);
  });
});
