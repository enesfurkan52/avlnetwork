import type {
  IsoDateString,
  IsoUtcString,
  PageRequest,
  SortDirection,
} from "./common";

export const FlightStatus = {
  Filed: "filed",
  Completed: "completed",
  Diverted: "diverted",
  Cancelled: "cancelled",
} as const;

export type FlightStatus = (typeof FlightStatus)[keyof typeof FlightStatus];

export interface FlightDto {
  id: string;
  flightPlanReference: string;
  userId: string;
  callsign: string;
  aircraftIcao: string;
  airlineIcao: string | null;
  registration: string | null;
  departure: string;
  destination: string;
  alternate: string | null;
  cruiseAltitudeFt: number;
  cruiseSpeedKts: number;
  route: string;
  remarks: string;
  status: FlightStatus;
  filedAtUtc: IsoUtcString;
  departedAtUtc: IsoUtcString | null;
  arrivedAtUtc: IsoUtcString | null;
  durationMinutes: number | null;
  distanceNm: number | null;
}

export const FlightHistorySortField = {
  FiledAt: "filedAt",
  Callsign: "callsign",
  Departure: "departure",
  Destination: "destination",
  Aircraft: "aircraft",
  Duration: "duration",
  Distance: "distance",
  Status: "status",
} as const;

export type FlightHistorySortField =
  (typeof FlightHistorySortField)[keyof typeof FlightHistorySortField];

export interface FlightHistoryQuery extends PageRequest {
  search?: string;
  statuses?: readonly FlightStatus[];
  aircraftIcao?: string;
  dateFrom?: IsoDateString;
  dateTo?: IsoDateString;
  sortBy?: FlightHistorySortField;
  sortDirection?: SortDirection;
}

export interface FlightHistorySummaryDto {
  totalFlights: number;
  completedFlights: number;
  divertedFlights: number;
  cancelledFlights: number;
  filedFlights: number;
  totalHours: number;
  totalDistanceNm: number;
  completionRate: number;
}
