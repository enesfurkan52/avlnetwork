import { describe, expect, it } from "vitest";

import { normalizeClientIp } from "./geoip";

describe("GeoIP client address validation", () => {
  it.each([
    ["88.255.1.2", "88.255.1.2"],
    ["88.255.1.2:443", "88.255.1.2"],
    ["::ffff:88.255.1.2", "88.255.1.2"],
    ["[2001:4860:4860::8888]:443", "2001:4860:4860::8888"],
  ])("accepts public address %s", (input, expected) => {
    expect(normalizeClientIp(input)).toBe(expected);
  });

  it.each([
    null,
    "",
    "127.0.0.1",
    "10.0.0.4",
    "172.16.0.2",
    "192.168.1.8",
    "::1",
    "fd00::1",
    "not-an-address",
  ])("rejects private or malformed address %s", (input) => {
    expect(normalizeClientIp(input)).toBeNull();
  });
});
