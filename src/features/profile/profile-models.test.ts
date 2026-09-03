import { describe, expect, it } from "vitest";

import { Simulator } from "@/contracts";

import {
  achievementProgress,
  countryName,
  simulatorName,
} from "./profile-models";

describe("profile models", () => {
  it("calculates and clamps achievement progress", () => {
    expect(achievementProgress({ progress: 18, target: 25 })).toBe(72);
    expect(achievementProgress({ progress: 8, target: 4 })).toBe(100);
    expect(achievementProgress({ progress: 1, target: 0 })).toBe(0);
  });

  it("resolves country and simulator labels", () => {
    expect(countryName("TR")).toBe("T\u00fcrkiye");
    expect(countryName("ZZ")).toBe("ZZ");
    expect(simulatorName(Simulator.XPlane11)).toBe("X-Plane 11");
    expect(simulatorName(Simulator.XPlane12)).toBe("X-Plane 12");
  });
});
