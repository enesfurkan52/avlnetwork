import type { IsoUtcString } from "./common";

export const FlightPlanStatus = {
  Draft: "draft",
  Filed: "filed",
  Cancelled: "cancelled",
  Completed: "completed",
  Diverted: "diverted",
} as const;

export type FlightPlanStatus =
  (typeof FlightPlanStatus)[keyof typeof FlightPlanStatus];

export type FlightRules = "I" | "V" | "Y" | "Z";
export type FlightType = "S" | "N" | "G" | "M" | "X";
export type WakeCategory = "L" | "M" | "H" | "J";
export type VoiceCapability = "voice" | "receive" | "text";
export type FlightPlanSimulator = "MSFS2020" | "MSFS2024" | "XP11" | "XP12";
export type ReadinessStatus = "ready" | "partial" | "unavailable";
export type PilotClientEligibility = "eligible" | "review" | "unavailable";

export interface FlightPlanFieldsDto {
  callsign: string;
  flightNumber: string | null;
  aircraftIcao: string;
  airlineIcao: string | null;
  registration: string | null;
  wakeCategory: WakeCategory | null;
  flightRules: FlightRules;
  typeOfFlight: FlightType;
  numberOfAircraft: number | null;
  equipmentCode: string | null;
  surveillanceCapability: string | null;
  navigationCapabilities: string | null;
  performanceCategory: string | null;
  dataLinkCapability: string | null;
  adsbCapability: string | null;
  selcal: string | null;
  modeSAddress: string | null;
  pbnCode: string | null;
  departure: string;
  destination: string;
  alternate: string | null;
  secondaryAlternate: string | null;
  eobtUtc: string | null;
  estimatedEnrouteTime: string | null;
  fuelEndurance: string | null;
  personsOnBoard: number | null;
  cruiseAltitudeFt: number | null;
  cruiseSpeedKts: number | null;
  departureRunway: string | null;
  arrivalRunway: string | null;
  sid: string | null;
  star: string | null;
  approach: string | null;
  routeRemarks: string;
  route: string;
  remarks: string;
  advancedIcao: Record<string, string>;
  voiceCapability: VoiceCapability;
  preferredLanguage: string | null;
  simulator: FlightPlanSimulator | null;
  modelMatchingStatus: ReadinessStatus | null;
  networkRulesAccepted: boolean;
  pilotClientEligibility: PilotClientEligibility | null;
}

export interface FlightPlanDraftDto extends FlightPlanFieldsDto {
  id: string;
  userId: string;
  savedAtUtc: IsoUtcString;
}

export type SaveFlightPlanDraftRequest = FlightPlanFieldsDto;

export interface FileFlightPlanRequest extends FlightPlanFieldsDto {
  cruiseAltitudeFt: number;
  cruiseSpeedKts: number;
}

export interface FlightPlanDto extends FileFlightPlanRequest {
  id: string;
  reference: string;
  userId: string;
  status: FlightPlanStatus;
  filedAtUtc: IsoUtcString;
  updatedAtUtc: IsoUtcString;
}
