import { describe, expect, it } from "vitest";

import {
  deriveAirlineIcaoFromCallsign,
  resolveAirlineIcao,
} from "./flight-plan-airline";

describe("deriveAirlineIcaoFromCallsign", () => {
  it("extracts leading airline ICAO before digits", () => {
    expect(deriveAirlineIcaoFromCallsign("THY123")).toBe("THY");
    expect(deriveAirlineIcaoFromCallsign("dlh82gd")).toBe("DLH");
    expect(deriveAirlineIcaoFromCallsign("PGT651")).toBe("PGT");
    expect(deriveAirlineIcaoFromCallsign("SAS2A")).toBe("SAS");
    expect(deriveAirlineIcaoFromCallsign("TRA3465")).toBe("TRA");
  });

  it("returns null for tail-number style callsigns", () => {
    expect(deriveAirlineIcaoFromCallsign("VPBBZ")).toBeNull();
    expect(deriveAirlineIcaoFromCallsign("TCEMY")).toBeNull();
    expect(deriveAirlineIcaoFromCallsign("N172SP")).toBeNull();
  });
});

describe("resolveAirlineIcao", () => {
  it("keeps explicit airline over callsign derivation", () => {
    expect(resolveAirlineIcao("BAW", "THY123")).toBe("BAW");
  });

  it("fills missing airline from callsign for AVLpilot active-plan fetch", () => {
    expect(resolveAirlineIcao(null, "THY2WK")).toBe("THY");
    expect(resolveAirlineIcao("", "AVL1002")).toBe("AVL");
    expect(resolveAirlineIcao(null, "VPBBZ")).toBeNull();
  });
});
