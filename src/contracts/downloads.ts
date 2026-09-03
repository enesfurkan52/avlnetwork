import type { IsoUtcString } from "./common";

export interface SystemRequirementDto {
  label: string;
  minimum: string;
  recommended: string;
}

export interface InstallationStepDto {
  step: number;
  title: string;
  description: string;
}

export type ClientReleasePlatform = "windows" | "linux";
export type ClientReleasePackageType =
  | "windowsInstaller"
  | "appImage"
  | "deb"
  | "rpm"
  | "pacman"
  | "aurSource"
  | "simBridge";

export interface ClientReleaseArtifactDto {
  platform: ClientReleasePlatform;
  architecture: "x64";
  packageType: ClientReleasePackageType;
  url: string;
  fileName: string;
  sizeBytes: number | null;
  sha256: string | null;
  signatureUrl: string | null;
  repositoryUrl: string | null;
}

export interface DownloadReleaseDto {
  productName: string;
  version: string;
  channel: "stable";
  distribution: "publicTest" | "production";
  platform: "windows";
  architecture: "x64";
  fileSizeMb: number | null;
  publishedAtUtc: IsoUtcString;
  downloadUrl: string | null;
  isDownloadConfigured: boolean;
  changelog: readonly string[];
  requirements: readonly SystemRequirementDto[];
  installationSteps: readonly InstallationStepDto[];
  artifacts: readonly ClientReleaseArtifactDto[];
}

export interface DownloadPolicyDto {
  minimumVersion: string;
  latestVersion: string;
  downloadUrl: string | null;
  message: string | null;
  updatedAtUtc: IsoUtcString;
}

export interface CurrentDownloadDto {
  policy: DownloadPolicyDto;
  release: DownloadReleaseDto | null;
}
