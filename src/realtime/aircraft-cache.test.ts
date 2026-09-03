import { describe, expect, it } from "vitest";

import {
  hydrateAircraftSnapshot,
  reconcileAuthoritativeAircraft,
} from "./aircraft-cache";

describe("realtime aircraft cache authority", () => {
  it("hydrates Redis snapshot aircraft before interest reconciliation", () => {
    const cache = new Map<string, { networkSessionId: string }>();
    hydrateAircraftSnapshot(cache, [{ networkSessionId: "remote-session" }]);
    expect(cache.has("remote-session")).toBe(true);
  });

  it("removes entries only after an authoritative snapshot omits them", () => {
    const cache = new Map([
      ["present", { networkSessionId: "present" }],
      ["expired", { networkSessionId: "expired" }],
    ]);
    expect(
      reconcileAuthoritativeAircraft(cache, [{ networkSessionId: "present" }]),
    ).toEqual(["expired"]);
  });
});
