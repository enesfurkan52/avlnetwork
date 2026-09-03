import type { IsoUtcString } from "./common";
import type { FlightRules, FlightType, WakeCategory } from "./flight-plans";

export type SimBriefIdentifierType = "pilotId" | "alias";

export interface SimBriefImportRequest {
  identifier: string;
}

export interface SimBriefFlightPlanFieldsDto {
  callsign?: string;
  flightNumber?: string;
  airlineIcao?: string;
  aircraftIcao?: string;
  registration?: string;
  departure?: string;
  destination?: string;
  alternate?: string;
  secondaryAlternate?: string;
  cruiseAltitudeFt?: number;
  cruiseSpeedKts?: number;
  route?: string;
  eobtUtc?: string;
  estimatedEnrouteTime?: string;
  fuelEndurance?: string;
  personsOnBoard?: number;
  equipmentCode?: string;
  surveillanceCapability?: string;
  wakeCategory?: WakeCategory;
  flightRules?: FlightRules;
  typeOfFlight?: FlightType;
  numberOfAircraft?: number;
  navigationCapabilities?: string;
  performanceCategory?: string;
  dataLinkCapability?: string;
  adsbCapability?: string;
  selcal?: string;
  modeSAddress?: string;
  pbnCode?: string;
  sid?: string;
  star?: string;
  departureRunway?: string;
  arrivalRunway?: string;
  approach?: string;
  routeRemarks?: string;
  remarks?: string;
  advancedIcao?: Readonly<Record<string, string>>;
}

export interface SimBriefImportResultDto {
  identifier: string;
  identifierType: SimBriefIdentifierType;
  importedAtUtc: IsoUtcString;
  ofpGeneratedAtUtc: IsoUtcString | null;
  values: SimBriefFlightPlanFieldsDto;
  importedFields: readonly string[];
  unavailableFields: readonly string[];
  warnings: readonly string[];
}
