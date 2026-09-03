import type { CountryCode, IsoUtcString, Simulator } from "./common";
import type { UserProfileDto } from "./users";

export interface SignInRequest {
  email: string;
  password: string;
  rememberMe: boolean;
}

export interface RegisterRequest {
  realName: string;
  displayName: string;
  email: string;
  password: string;
  countryCode: CountryCode;
  preferredSimulator: Simulator;
  acceptRules: boolean;
  deviceProof?: {
    challengeId: string;
    nonce: string;
    publicKey: { kty: "EC"; crv: "P-256"; x: string; y: string };
    signature: string;
  };
}

export interface PasswordResetRequest {
  email: string;
}

export interface PilotIdReminderRequest {
  email: string;
  password: string;
}

export interface PasswordResetConfirmRequest {
  token: string;
  password: string;
}

export interface EmailVerificationRequest {
  token: string;
}

export interface EmailVerificationResendRequest {
  email: string;
}

export interface PasswordResetResultDto {
  accepted: boolean;
  message: string;
}

export interface PilotIdReminderResultDto {
  accepted: boolean;
  message: string;
}

export interface AuthSessionDto {
  sessionId: string;
  userId: string;
  pilotId: string;
  displayName: string;
  email: string;
  rememberMe: boolean;
  issuedAtUtc: IsoUtcString;
  expiresAtUtc: IsoUtcString;
}

export interface AuthResultDto {
  session: AuthSessionDto;
  user: UserProfileDto;
}

export interface RegistrationResultDto {
  accepted: true;
  email: string;
  status: "verification_required" | "review_required" | "active";
  pilotId?: string;
  verificationRequired: boolean;
  message: string;
}

export interface RegistrationChallengeDto {
  challengeId: string;
  nonce: string;
  expiresAtUtc: IsoUtcString;
}

export interface TokenPairDto {
  tokenType: "Bearer";
  accessToken: string;
  expiresInSeconds: number;
  refreshToken: string;
  refreshExpiresAtUtc: IsoUtcString;
  session: AuthSessionDto;
  user: UserProfileDto;
}
