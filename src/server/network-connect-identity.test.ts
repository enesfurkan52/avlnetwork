import { describe, expect, it } from "vitest";

import { resolveNetworkConnectIdentity } from "./network-connect-identity";

const plan = {
  callsign: "THY123",
  aircraftIcao: "A20N",
  airlineIcao: "THY",
};

describe("resolveNetworkConnectIdentity", () => {
  it("keeps confirmed livery and airline for pilot-confirmed connects", () => {
    expect(
      resolveNetworkConnectIdentity(
        plan,
        { liveryIdentifier: "THY" },
        {
          callsign: "THY123",
          aircraftIcao: "A20N",
          airlineIcao: "THY",
          liveryIdentifier: "THY",
        },
      ),
    ).toEqual({
      callsign: "THY123",
      aircraftIcao: "A20N",
      airlineIcao: "THY",
      liveryIdentifier: "THY",
    });
  });

  it("does not blank confirmed livery when only top-level paint token is sent", () => {
    expect(
      resolveNetworkConnectIdentity(
        plan,
        { liveryIdentifier: "PGT" },
        {
          callsign: "PGT42K",
          aircraftIcao: "B38M",
          airlineIcao: "PGT",
        },
      ).liveryIdentifier,
    ).toBe("PGT");
  });

  it("falls back to filed plan airline when confirmed airline is empty", () => {
    expect(
      resolveNetworkConnectIdentity(
        plan,
        {},
        {
          callsign: "THY123",
          aircraftIcao: "A20N",
          airlineIcao: null,
        },
      ),
    ).toMatchObject({
      airlineIcao: "THY",
      liveryIdentifier: "THY",
    });
  });

  it("keeps legacy title-based livery when confirmed identity is absent", () => {
    expect(
      resolveNetworkConnectIdentity(plan, {
        simulatorAircraftTitle: "Fenix A320 THY",
        liveryIdentifier: undefined,
      }).liveryIdentifier,
    ).toBe("Fenix A320 THY");
  });

  it("replaces conflicting ExactIcao fallback paint names with airline ICAO", () => {
    expect(
      resolveNetworkConnectIdentity(
        plan,
        { liveryIdentifier: "Germanwings" },
        {
          callsign: "THY123",
          aircraftIcao: "A20N",
          airlineIcao: "THY",
          liveryIdentifier: "Germanwings",
        },
      ),
    ).toMatchObject({
      airlineIcao: "THY",
      liveryIdentifier: "THY",
    });
  });

  it("keeps paint tokens that already name the airline ICAO", () => {
    expect(
      resolveNetworkConnectIdentity(
        plan,
        { liveryIdentifier: "FSLTL A320 THY Special" },
        {
          callsign: "THY123",
          aircraftIcao: "A20N",
          airlineIcao: "THY",
          liveryIdentifier: "FSLTL A320 THY Special",
        },
      ).liveryIdentifier,
    ).toBe("FSLTL A320 THY Special");
  });
});
