// @vitest-environment node

import type { IncomingMessage } from "node:http";

import { describe, expect, it } from "vitest";

import { realtimeClientIp, RealtimeConnectionGuard } from "./connection-guard";

describe("realtime connection admission", () => {
  it("normalizes the CloudFront viewer address before applying limits", () => {
    const request = {
      headers: { "x-avl-client-ip": "203.0.113.8:53120" },
      socket: { remoteAddress: "10.0.0.2" },
    } as unknown as IncomingMessage;

    expect(realtimeClientIp(request)).toBe("203.0.113.8");
  });

  it("limits concurrent sockets per address and releases capacity", () => {
    const guard = new RealtimeConnectionGuard(10, 2, 60);
    expect(guard.admit("203.0.113.1").allowed).toBe(true);
    expect(guard.admit("203.0.113.1").allowed).toBe(true);
    expect(guard.admit("203.0.113.1")).toEqual({
      allowed: false,
      reason: "ip-capacity",
    });
    guard.release("203.0.113.1");
    expect(guard.admit("203.0.113.1").allowed).toBe(true);
  });

  it("throttles repeated connection attempts without penalizing other addresses", () => {
    const guard = new RealtimeConnectionGuard(10, 10, 2);
    expect(guard.admit("203.0.113.1", 0).allowed).toBe(true);
    guard.release("203.0.113.1");
    expect(guard.admit("203.0.113.1", 0).allowed).toBe(true);
    guard.release("203.0.113.1");
    expect(guard.admit("203.0.113.1", 0)).toEqual({
      allowed: false,
      reason: "connection-rate",
    });
    expect(guard.admit("203.0.113.2", 0).allowed).toBe(true);
  });
});
