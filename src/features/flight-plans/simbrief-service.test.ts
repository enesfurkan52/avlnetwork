import { describe, expect, it } from "vitest";

import { simBriefFieldsToFormValues } from "./simbrief-service";

describe("simBriefFieldsToFormValues", () => {
  it("converts canonical numeric fields to editable form strings", () => {
    expect(
      simBriefFieldsToFormValues({
        callsign: "AVL1042",
        cruiseAltitudeFt: 36_000,
        cruiseSpeedKts: 455,
        numberOfAircraft: 1,
        personsOnBoard: 162,
      }),
    ).toMatchObject({
      callsign: "AVL1042",
      cruiseAltitudeFt: "36000",
      cruiseSpeedKts: "455",
      numberOfAircraft: "1",
      personsOnBoard: "162",
    });
  });

  it("does not invent values that were absent upstream", () => {
    expect(simBriefFieldsToFormValues({ departure: "LTFM" })).toEqual({
      departure: "LTFM",
    });
  });
});
