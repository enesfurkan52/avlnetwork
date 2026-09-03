import {
  FlightHistorySortField,
  FlightStatus,
  type FlightHistoryQuery,
  type SortDirection,
} from "@/contracts";

export const FLIGHT_HISTORY_PAGE_SIZE = 6;

export interface FlightHistoryUrlState {
  search: string;
  status: "all" | (typeof FlightStatus)[keyof typeof FlightStatus];
  aircraftIcao: string;
  dateFrom: string;
  dateTo: string;
  sortBy: (typeof FlightHistorySortField)[keyof typeof FlightHistorySortField];
  sortDirection: SortDirection;
  page: number;
}

export type FlightHistorySearchParams = Record<
  string,
  string | string[] | undefined
>;

const statuses = new Set<string>(Object.values(FlightStatus));
const sortFields = new Set<string>(Object.values(FlightHistorySortField));
const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function validDate(value: string): string {
  if (!isoDatePattern.test(value)) {
    return "";
  }

  const timestamp = Date.parse(value + "T00:00:00.000Z");
  return Number.isFinite(timestamp) &&
    new Date(timestamp).toISOString().slice(0, 10) === value
    ? value
    : "";
}

export function parseFlightHistoryState(
  params: FlightHistorySearchParams,
): FlightHistoryUrlState {
  const statusValue = first(params.status).toLocaleLowerCase("en-US");
  const sortValue = first(params.sort);
  const directionValue = first(params.direction);
  const requestedPage = Number.parseInt(first(params.page), 10);

  return {
    search: first(params.search).trim().slice(0, 80),
    status: statuses.has(statusValue)
      ? (statusValue as FlightHistoryUrlState["status"])
      : "all",
    aircraftIcao: first(params.aircraft)
      .trim()
      .toLocaleUpperCase("en-US")
      .slice(0, 4),
    dateFrom: validDate(first(params.from)),
    dateTo: validDate(first(params.to)),
    sortBy: sortFields.has(sortValue)
      ? (sortValue as FlightHistoryUrlState["sortBy"])
      : FlightHistorySortField.FiledAt,
    sortDirection: directionValue === "asc" ? "asc" : "desc",
    page:
      Number.isFinite(requestedPage) && requestedPage > 0
        ? Math.min(requestedPage, 10_000)
        : 1,
  };
}

export function toFlightHistoryQuery(
  state: FlightHistoryUrlState,
): FlightHistoryQuery {
  return {
    page: state.page,
    pageSize: FLIGHT_HISTORY_PAGE_SIZE,
    ...(state.search ? { search: state.search } : {}),
    ...(state.status === "all" ? {} : { statuses: [state.status] }),
    ...(state.aircraftIcao ? { aircraftIcao: state.aircraftIcao } : {}),
    ...(state.dateFrom ? { dateFrom: state.dateFrom } : {}),
    ...(state.dateTo ? { dateTo: state.dateTo } : {}),
    sortBy: state.sortBy,
    sortDirection: state.sortDirection,
  };
}

export function createFlightHistoryHref(state: FlightHistoryUrlState): string {
  const params = new URLSearchParams();
  if (state.search) params.set("search", state.search.trim());
  if (state.status !== "all") params.set("status", state.status);
  if (state.aircraftIcao) {
    params.set(
      "aircraft",
      state.aircraftIcao.trim().toLocaleUpperCase("en-US"),
    );
  }
  if (state.dateFrom) params.set("from", state.dateFrom);
  if (state.dateTo) params.set("to", state.dateTo);
  if (state.sortBy !== FlightHistorySortField.FiledAt) {
    params.set("sort", state.sortBy);
  }
  if (state.sortDirection !== "desc") {
    params.set("direction", state.sortDirection);
  }
  if (state.page > 1) params.set("page", String(state.page));

  const search = params.toString();
  return search ? "/flight-history?" + search : "/flight-history";
}

export function hasFlightHistoryFilters(state: FlightHistoryUrlState): boolean {
  return Boolean(
    state.search ||
    state.status !== "all" ||
    state.aircraftIcao ||
    state.dateFrom ||
    state.dateTo,
  );
}
