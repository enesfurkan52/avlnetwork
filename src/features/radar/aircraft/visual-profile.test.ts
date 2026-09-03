import { describe, expect, it } from "vitest";

import {
  AircraftVisualProfileResolver,
  resolveAircraftVisualProfile,
} from "./visual-profile";

describe("aircraft visual profile resolver", () => {
  it.each([
    ["C172", "light", "ga-p1", 0.78],
    ["AT72", "turboprop", "turboprop-t2", 0.94],
    ["ATR72", "turboprop", "turboprop-t2", 0.94],
    ["E190", "regional-jet", "regional-jet-j2", 0.93],
    ["A320", "narrow-body", "airliner-j2", 1],
    ["A321", "narrow-body", "airliner-j2", 1.03],
    ["A359", "wide-body", "airliner-j2", 1.13],
    ["A350", "wide-body", "airliner-j2", 1.13],
    ["B77W", "wide-body", "airliner-j2", 1.13],
    ["B777", "wide-body", "airliner-j2", 1.13],
    ["B748", "very-large", "airliner-j4", 1.24],
    ["A388", "very-large", "airliner-j4", 1.26],
    ["A380", "very-large", "airliner-j4", 1.26],
    ["GLF6", "business-jet", "business-jet-j2", 0.86],
    ["G650", "business-jet", "business-jet-j2", 0.86],
    ["C130", "military-transport", "military-transport-t4", 1.08],
    ["H135", "helicopter", "helicopter", 0.84],
    ["F16", "military-fighter", "fighter-j1", 0.8],
    ["AN225", "cargo", "cargo-heavy-j6", 1.26],
    ["GLID", "glider", "glider", 0.86],
  ] as const)("resolves %s", (icao, category, iconKey, relativeScale) => {
    expect(resolveAircraftVisualProfile(icao)).toMatchObject({
      category,
      iconKey,
      relativeScale,
    });
  });

  it("keeps passenger-capable 747 types out of cargo inference", () => {
    expect(resolveAircraftVisualProfile("B744")).toMatchObject({
      category: "wide-body",
      iconKey: "airliner-j4",
    });
  });

  it("uses wake only for safe unknown scaling", () => {
    expect(resolveAircraftVisualProfile("X123", "H")).toMatchObject({
      category: "unknown",
      iconKey: "generic",
      relativeScale: 1.15,
      source: "wake",
    });
    expect(resolveAircraftVisualProfile("ZZZZ", "J")).toMatchObject({
      category: "unknown",
      iconKey: "generic",
      relativeScale: 1.24,
    });
  });

  it("caches normalized ICAO and wake results outside render frames", () => {
    const resolver = new AircraftVisualProfileResolver(2);
    const first = resolver.resolve(" a320 ", "m");
    expect(resolver.resolve("A320", "M")).toBe(first);
    expect(resolver.resolutionCount).toBe(1);
    resolver.resolve("C172", "L");
    resolver.resolve("A388", "J");
    expect(resolver.cacheSize).toBe(2);
    resolver.resolve("A320", "M");
    expect(resolver.resolutionCount).toBe(4);
  });
});
