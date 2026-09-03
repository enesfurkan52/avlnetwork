import type { IsoUtcString } from "./common";
import type { StructuredContentBlockDto } from "./announcements";

export const SupportCategory = {
  Account: "account",
  PilotClient: "pilotClient",
  FlightOperations: "flightOperations",
  Rules: "rules",
  Technical: "technical",
} as const;

export type SupportCategory =
  (typeof SupportCategory)[keyof typeof SupportCategory];

export interface FaqDto {
  id: string;
  slug: string;
  category: SupportCategory;
  question: string;
  content: readonly StructuredContentBlockDto[];
  keywords: readonly string[];
}

export interface ContactSupportRequest {
  name: string;
  email: string;
  category: SupportCategory;
  subject: string;
  message: string;
}

export interface ReportIssueRequest {
  name: string;
  email: string;
  area: "website" | "pilotClient" | "account" | "flightPlan";
  severity: "low" | "normal" | "high";
  summary: string;
  description: string;
  stepsToReproduce: string | null;
}

export interface SupportTicketDto {
  id: string;
  reference: string;
  type: "contact" | "issue";
  subject: string;
  status:
    | "open"
    | "inProgress"
    | "waitingUser"
    | "waitingStaff"
    | "resolved"
    | "closed"
    | "merged";
  severity: "low" | "normal" | "high";
  createdAtUtc: IsoUtcString;
  updatedAtUtc: IsoUtcString;
}
