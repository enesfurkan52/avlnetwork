import type { IsoUtcString } from "./common";

export interface ClientPolicyDto {
  supported: boolean;
  updateRequired: boolean;
  minimumVersion: string;
  latestVersion: string;
  downloadUrl: string | null;
  message: string | null;
}

export interface ClientVersionInfoDto {
  latestVersion: string;
  minimumVersion: string;
  mandatory: boolean;
  downloadUrl: string;
  releaseNotes: readonly string[];
}

export interface NetworkConnectRequest {
  flightPlanId: string;
  callsign: string;
  aircraftIcao: string;
  simulator: "MSFS2020" | "MSFS2024" | "XP11" | "XP12";
  clientVersion: string;
  instanceId: string;
  simConnectConnected: boolean;
}

export interface NetworkConnectResultDto {
  networkSessionId: string;
  webSocketUrl: string;
  ticket: string;
  ticketExpiresAtUtc: IsoUtcString;
  protocolVersion: 1;
  heartbeatIntervalSeconds: number;
}

export interface RadarTicketDto {
  webSocketUrl: string;
  ticket: string;
  ticketExpiresAtUtc: IsoUtcString;
  protocolVersion: 1;
}

export interface VoiceTicketDto {
  voiceControlUrl: string;
  ticket: string;
  ticketExpiresAtUtc: IsoUtcString;
  voiceProtocolVersion: 1;
}
