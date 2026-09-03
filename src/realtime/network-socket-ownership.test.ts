// @vitest-environment node

import { describe, expect, it } from "vitest";

import { NetworkSocketOwnership } from "./network-socket-ownership";

describe("network socket ownership", () => {
  it("allows exactly one writer for a network session", () => {
    const registry = new NetworkSocketOwnership<object>();
    const first = {};
    const second = {};

    expect(registry.claim("session-1", first)).toBe(true);
    expect(registry.isClaimed("session-1")).toBe(true);
    expect(registry.claim("session-1", second)).toBe(false);
    expect(registry.owns("session-1", first)).toBe(true);
  });

  it("does not let a rejected socket release the active owner", () => {
    const registry = new NetworkSocketOwnership<object>();
    const owner = {};
    const rejected = {};

    expect(registry.claim("session-1", owner)).toBe(true);
    expect(registry.release("session-1", rejected)).toBe(false);
    expect(registry.claim("session-1", rejected)).toBe(false);
    expect(registry.release("session-1", owner)).toBe(true);
    expect(registry.isClaimed("session-1")).toBe(false);
    expect(registry.claim("session-1", rejected)).toBe(true);
  });
});
