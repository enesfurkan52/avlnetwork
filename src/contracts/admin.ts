import type { StructuredContentBlockDto } from "./announcements";
import type {
  ClientReleaseArtifactDto,
  InstallationStepDto,
  SystemRequirementDto,
} from "./downloads";

export interface AdminAnnouncementInput {
  sourceLocale: "en" | "tr";
  slug: string;
  title: string;
  excerpt: string;
  category: "network" | "client" | "operations" | "maintenance" | "community";
  author: string;
  featured: boolean;
  content: readonly StructuredContentBlockDto[];
}

export interface AdminReleaseInput {
  version: string;
  minimumSupportedVersion: string;
  fileSizeMb: number | null;
  downloadUrl: string | null;
  changelog: readonly string[];
  requirements: readonly SystemRequirementDto[];
  installationSteps: readonly InstallationStepDto[];
  artifacts?: readonly ClientReleaseArtifactDto[];
}

export interface AdminFaqInput {
  sourceLocale: "en" | "tr";
  slug: string;
  category:
    "account" | "pilotClient" | "flightOperations" | "rules" | "technical";
  question: string;
  content: readonly StructuredContentBlockDto[];
  keywords: readonly string[];
  sortOrder: number;
}
