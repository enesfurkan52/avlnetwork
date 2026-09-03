import { FlightStatus, type FlightDto } from "@/contracts";
import { describe, expect, it } from "vitest";

import {
  getFlightDurationLabel,
  getFlightRouteLabel,
  getPilotFirstName,
} from "./dashboard-models";

const flight: FlightDto = {
  aircraftIcao: "A21N",
  airlineIcao: "THY",
  alternate: "EDDK",
  arrivedAtUtc: "2026-07-14T17:31:00.000Z",
  callsign: "THY6RJ",
  cruiseAltitudeFt: 36000,
  cruiseSpeedKts: 455,
  departedAtUtc: "2026-07-14T14:42:00.000Z",
  departure: "LTFM",
  destination: "EDDF",
  distanceNm: 1006,
  durationMinutes: 169,
  filedAtUtc: "2026-07-14T14:08:00.000Z",
  flightPlanReference: "FPL-260714-0188",
  id: "flt_test",
  registration: "TC-LSG",
  remarks: "PBN/A1B1C1D1",
  route: "TUDBU UL333 ROLIN",
  status: FlightStatus.Completed,
  userId: "usr_test",
};

describe("dashboard presentation models", () => {
  it("uses the first public display-name segment in the welcome message", () => {
    expect(getPilotFirstName("  Alex Morgan  ")).toBe("Alex");
    expect(getPilotFirstName("   ")).toBe("Pilot");
  });

  it("formats routes and durations for compact flight views", () => {
    expect(getFlightRouteLabel(flight)).toBe("LTFM → EDDF");
    expect(getFlightDurationLabel(flight)).toBe("2 hr 49 min");
  });

  it("distinguishes a filed flight that has not departed", () => {
    expect(
      getFlightDurationLabel({
        ...flight,
        arrivedAtUtc: null,
        departedAtUtc: null,
        distanceNm: null,
        durationMinutes: null,
        status: FlightStatus.Filed,
      }),
    ).toBe("Awaiting flight");
  });
});
