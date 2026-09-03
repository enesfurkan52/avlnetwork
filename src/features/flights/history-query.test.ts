import { describe, expect, it } from "vitest";

import { FlightHistorySortField, FlightStatus } from "@/contracts";

import {
  createFlightHistoryHref,
  parseFlightHistoryState,
  toFlightHistoryQuery,
} from "./history-query";

describe("flight-history URL state", () => {
  it("parses and normalizes supported filters", () => {
    const state = parseFlightHistoryState({
      aircraft: " a21n ",
      direction: "asc",
      from: "2026-06-01",
      page: "2",
      search: "  LTFM ",
      sort: FlightHistorySortField.Distance,
      status: FlightStatus.Completed,
      to: "2026-07-15",
    });

    expect(state).toMatchObject({
      aircraftIcao: "A21N",
      page: 2,
      search: "LTFM",
      sortBy: FlightHistorySortField.Distance,
      sortDirection: "asc",
      status: FlightStatus.Completed,
    });
  });

  it("falls back safely for unsupported values", () => {
    const state = parseFlightHistoryState({
      direction: "sideways",
      from: "2026-02-31",
      page: "-4",
      sort: "unknown",
      status: "unknown",
    });

    expect(state.page).toBe(1);
    expect(state.status).toBe("all");
    expect(state.dateFrom).toBe("");
    expect(state.sortBy).toBe(FlightHistorySortField.FiledAt);
    expect(state.sortDirection).toBe("desc");
  });

  it("serializes only meaningful non-default parameters", () => {
    const href = createFlightHistoryHref(
      parseFlightHistoryState({
        aircraft: "b38m",
        page: "3",
        status: FlightStatus.Diverted,
      }),
    );

    expect(href).toBe("/flight-history?status=diverted&aircraft=B38M&page=3");
  });

  it("maps URL state to the typed service contract", () => {
    const query = toFlightHistoryQuery(
      parseFlightHistoryState({ status: FlightStatus.Cancelled }),
    );

    expect(query.statuses).toEqual([FlightStatus.Cancelled]);
    expect(query.pageSize).toBe(6);
  });
});
