import type {
  AccountStatus,
  CountryCode,
  IsoUtcString,
  Simulator,
} from "./common";
import type { FlightStatus } from "./flights";
import type { PilotStatisticsDto } from "./statistics";

export interface UserProfileDto {
  id: string;
  pilotId: string;
  avatarUrl: string | null;
  realName: string;
  displayName: string;
  email: string;
  countryCode: CountryCode;
  preferredSimulator: Simulator;
  accountStatus: AccountStatus;
  publicCallsign: string;
  bio: string | null;
  simBriefIdentifier: string | null;
  joinedAtUtc: IsoUtcString;
  lastSeenAtUtc: IsoUtcString;
  role:
    | "pilot"
    | "staffAdmin"
    | "superAdmin"
    | "userAdmin"
    | "contentEditor"
    | "supportAgent";
}

export interface NotificationDto {
  id: string;
  category:
    | "networkAnnouncement"
    | "clientUpdate"
    | "operationsNotice"
    | "community"
    | "support"
    | "accountSecurity";
  importance: "normal" | "important" | "critical";
  critical: boolean;
  title: string;
  description: string;
  href: string;
  publishedAtUtc: IsoUtcString;
  read: boolean;
}

export interface NotificationFeedDto {
  items: readonly NotificationDto[];
  unreadCount: number;
  nextCursor?: string | null;
}

export interface UpdateUserProfileRequest {
  displayName: string;
  countryCode: CountryCode;
  preferredSimulator: Simulator;
  bio: string | null;
}

export interface PublicPilotFlightDto {
  callsign: string;
  aircraftIcao: string;
  airlineIcao: string | null;
  departure: string;
  destination: string;
  status: Extract<FlightStatus, "completed" | "diverted">;
  completedAtUtc: IsoUtcString;
  durationMinutes: number | null;
  distanceNm: number | null;
}

export interface PublicPilotProfileDto {
  pilotId: string;
  avatarUrl: string | null;
  displayName: string;
  preferredSimulator: Simulator;
  bio: string | null;
  joinedAtUtc: IsoUtcString;
  isOwnProfile: boolean;
  statistics: PilotStatisticsDto | null;
  recentFlights: readonly PublicPilotFlightDto[] | null;
}

export interface AchievementDto {
  id: string;
  title: string;
  description: string;
  icon: "award" | "compass" | "globe" | "medal" | "plane" | "route";
  earnedAtUtc: IsoUtcString | null;
  progress: number;
  target: number;
}
