import type { IsoUtcString } from "./common";

export interface NetworkStatisticsDto {
  registeredPilots: number;
  flightsCompleted: number;
  flightHours: number;
  distanceNm: number;
  supportedSimulators: number;
  updatedAtUtc: IsoUtcString;
}

export interface ActivityDataPointDto {
  month: string;
  label: string;
  flights: number;
  hours: number;
  distanceNm: number;
}

export interface RankedUsageDto {
  code: string;
  label: string;
  flights: number;
  percentage: number;
}

export interface PilotStatisticsDto {
  totalFlights: number;
  completedFlights: number;
  totalHours: number;
  totalDistanceNm: number;
  completionRate: number;
  averageFlightMinutes: number;
  longestFlightNm: number;
  monthlyActivity: readonly ActivityDataPointDto[];
  favoriteAircraft: readonly RankedUsageDto[];
  favoriteAirlines: readonly RankedUsageDto[];
  favoriteAirports: readonly RankedUsageDto[];
  updatedAtUtc: IsoUtcString;
}
