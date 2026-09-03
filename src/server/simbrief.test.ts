// @vitest-environment node

import { describe, expect, it } from "vitest";

import { HttpProblem } from "./http";
import { mapSimBriefJson, normalizeSimBriefIdentifier } from "./simbrief";

const completeFixture = {
  fetch: { time: "1784471400" },
  general: {
    icao_airline: "AVL",
    flight_number: "1042",
    route: "TUDBU UL333 ROLIN UM860 PETAK T180 RIDAR",
    initial_altitude: "36000",
    sid_ident: "TUDBU1A",
    star_ident: "RIDAR2A",
    dx_rmk: "PBN/A1B1C1D1O1S2 DOF/260719 RMK/TCAS EQUIPPED",
  },
  origin: { icao_code: "LTFM", plan_rwy: "35R" },
  destination: { icao_code: "EDDF", plan_rwy: "25L" },
  alternate: { icao_code: "EDDK" },
  aircraft: {
    icaocode: "A21N",
    reg: "TC-AVL",
    cruise_tas: "455",
    equip: "SDE2E3FGHIRWY",
    transponder: "LB1",
    cat: "M",
    pbn: "PBN/A1B1C1D1O1S2",
    selcal: "ABCD",
    hexcode: "4BA123",
    per: "C",
  },
  times: {
    sched_out: "1784471400",
    est_time_enroute: "11700",
    endurance: "18000",
  },
  weights: { pax_count: "156" },
  crew: { pilots: "2", cabin: "4" },
  atc: {
    callsign: "AVL1042",
    flightplan_text:
      "(FPL-AVL1042-IS-A21N/M-SDE2E3FGHIRWY/LB1-LTFM1430-N0455F360 TUDBU1A TUDBU UL333 RIDAR RIDAR2A-EDDF0315 EDDK-PBN/A1B1C1D1O1S2 REG/TCAVL SEL/ABCD CODE/4BA123 RMK/TCAS EQUIPPED)",
  },
};

describe("SimBrief identifier validation", () => {
  it("distinguishes Pilot IDs and Navigraph Aliases", () => {
    expect(normalizeSimBriefIdentifier(" 7 ")).toEqual({
      identifier: "7",
      type: "pilotId",
    });
    expect(normalizeSimBriefIdentifier("Enes Pilot_42")).toEqual({
      identifier: "Enes Pilot_42",
      type: "alias",
    });
    expect(normalizeSimBriefIdentifier("12345678").type).toBe("alias");
  });

  it("rejects empty, oversized, and control-character identifiers", () => {
    for (const identifier of ["", "x".repeat(65), "pilot\nname"]) {
      expect(() => normalizeSimBriefIdentifier(identifier)).toThrow(
        HttpProblem,
      );
    }
  });
});

describe("mapSimBriefJson", () => {
  it("maps a JSON v2 OFP into the safe AVL flight-plan DTO", () => {
    const result = mapSimBriefJson(
      completeFixture,
      "pilot_alias",
      "alias",
      new Date("2026-07-19T12:00:00.000Z"),
    );

    expect(result.values).toMatchObject({
      callsign: "AVL1042",
      flightNumber: "1042",
      airlineIcao: "AVL",
      aircraftIcao: "A21N",
      registration: "TC-AVL",
      departure: "LTFM",
      destination: "EDDF",
      alternate: "EDDK",
      cruiseAltitudeFt: 36_000,
      cruiseSpeedKts: 455,
      eobtUtc: "1430",
      estimatedEnrouteTime: "0315",
      fuelEndurance: "0500",
      personsOnBoard: 162,
      route: "TUDBU UL333 ROLIN UM860 PETAK T180 RIDAR",
    });
    expect(result.values.advancedIcao).toMatchObject({
      CODE: "4BA123",
      DOF: "260719",
      PBN: "A1B1C1D1O1S2",
      REG: "TCAVL",
    });
    expect(result.unavailableFields).not.toContain("route");
    expect(JSON.stringify(result)).not.toContain("flightplan_text");
  });

  it("returns partial data and warnings instead of inventing invalid fields", () => {
    const result = mapSimBriefJson(
      {
        general: { route: "DCT" },
        origin: { icao_code: "INVALID" },
        destination: { icao_code: "EDDF" },
        aircraft: { icaocode: "A21N", cruise_tas: "9999" },
      },
      "42",
      "pilotId",
    );

    expect(result.values).not.toHaveProperty("departure");
    expect(result.values).not.toHaveProperty("cruiseSpeedKts");
    expect(result.values.destination).toBe("EDDF");
    expect(result.warnings).toHaveLength(2);
    expect(result.unavailableFields).toContain("departure");
  });
});
