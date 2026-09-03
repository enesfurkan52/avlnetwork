// @vitest-environment node

import { describe, expect, it } from "vitest";

import { normalizeTransportClientIp } from "./client-ip";

describe("transport client IP normalization", () => {
  it.each([
    ["203.0.113.10:44321", "203.0.113.10"],
    ["[2001:db8::1]:44321", "2001:db8::1"],
    ["::ffff:203.0.113.10", "203.0.113.10"],
    ["203.0.113.10, 198.51.100.7", "203.0.113.10"],
  ])("normalizes %s", (input, expected) => {
    expect(normalizeTransportClientIp(input)).toBe(expected);
  });

  it.each([null, "", "not-an-ip", "203.0.113.10:invalid"])(
    "rejects invalid address %s",
    (input) => {
      expect(normalizeTransportClientIp(input)).toBeNull();
    },
  );
});
