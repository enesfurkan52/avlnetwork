import type { CountryCode, IsoUtcString, Simulator } from "./common";

export interface ProfileSettingsDto {
  displayName: string;
  countryCode: CountryCode;
  preferredSimulator: Simulator;
  bio: string | null;
}

export interface NotificationSettingsDto {
  networkAnnouncements: boolean;
  clientUpdates: boolean;
  operationsNotices: boolean;
  communityDigest: boolean;
}

export interface PrivacySettingsDto {
  profileDiscoverable: boolean;
  showFlightStatistics: boolean;
  showFlightHistory: boolean;
}

export interface UserSettingsDto {
  userId: string;
  profile: ProfileSettingsDto;
  notifications: NotificationSettingsDto;
  privacy: PrivacySettingsDto;
  updatedAtUtc: IsoUtcString;
}

export type UpdateProfileSettingsRequest = ProfileSettingsDto;
export type UpdateNotificationSettingsRequest = NotificationSettingsDto;
export type UpdatePrivacySettingsRequest = PrivacySettingsDto;

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface ChangePasswordResultDto {
  changed: boolean;
  changedAtUtc: IsoUtcString;
}
