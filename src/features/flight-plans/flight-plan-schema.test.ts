import { describe, expect, it } from "vitest";

import {
  createFlightPlanDefaults,
  deriveWakeCategory,
  flightPlanSchema,
  normalizeCode,
  toDraftRequest,
  toFileRequest,
} from "./flight-plan-schema";

const completePlan = {
  ...createFlightPlanDefaults("thy6rj"),
  aircraftIcao: "a21n",
  airlineIcao: "thy",
  registration: "tc-lsg",
  departure: "ltfm",
  destination: "eddf",
  alternate: "eddk",
  cruiseAltitudeFt: "36000",
  cruiseSpeedKts: "455",
  route: "tudbu ul333 rolin",
  remarks: "PBN/A1B1C1D1",
  networkRulesAccepted: true,
};

describe("flight-plan validation", () => {
  it("accepts a complete operational flight plan", () => {
    expect(flightPlanSchema.safeParse(completePlan).success).toBe(true);
  });

  it("rejects matching departure and destination", () => {
    const result = flightPlanSchema.safeParse({
      ...completePlan,
      destination: "LTFM",
    });

    expect(result.success).toBe(false);
    expect(
      result.error?.issues.some((issue) => issue.path[0] === "destination"),
    ).toBe(true);
  });

  it("rejects invalid performance values", () => {
    const result = flightPlanSchema.safeParse({
      ...completePlan,
      cruiseAltitudeFt: "65000",
      cruiseSpeedKts: "fast",
    });

    expect(result.success).toBe(false);
  });

  it("requires network rules before filing", () => {
    const result = flightPlanSchema.safeParse({
      ...completePlan,
      networkRulesAccepted: false,
    });

    expect(result.success).toBe(false);
    expect(
      result.error?.issues.some(
        (issue) => issue.path[0] === "networkRulesAccepted",
      ),
    ).toBe(true);
  });
});

describe("flight-plan contract mapping", () => {
  it("normalizes operational codes for filing", () => {
    const request = toFileRequest(completePlan);

    expect(request.callsign).toBe("THY6RJ");
    expect(request.aircraftIcao).toBe("A21N");
    expect(request.route).toBe("TUDBU UL333 ROLIN");
    expect(request.cruiseAltitudeFt).toBe(36_000);
  });

  it("preserves incomplete values as a typed draft", () => {
    const request = toDraftRequest({
      ...createFlightPlanDefaults("AVL1042"),
      departure: "ltfm",
    });

    expect(request.departure).toBe("LTFM");
    expect(request.cruiseAltitudeFt).toBeNull();
  });

  it("normalizes code whitespace and case", () => {
    expect(normalizeCode("  a20n ")).toBe("A20N");
  });

  it("uses scheduled service and derives wake category for manual plans", () => {
    expect(createFlightPlanDefaults().typeOfFlight).toBe("S");
    expect(deriveWakeCategory("A320")).toBe("M");
    expect(deriveWakeCategory("B77W")).toBe("H");
    expect(deriveWakeCategory("A388")).toBe("J");
  });
});
