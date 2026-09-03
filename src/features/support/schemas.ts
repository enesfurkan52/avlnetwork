import { z } from "zod";

const nameSchema = z
  .string()
  .trim()
  .min(2, "Enter your name.")
  .max(80, "Keep your name under 80 characters.");

const emailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(160, "Keep your email under 160 characters.");

export const contactSupportSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  category: z.enum([
    "account",
    "pilotClient",
    "flightOperations",
    "rules",
    "technical",
  ]),
  subject: z
    .string()
    .trim()
    .min(5, "Add a subject with at least 5 characters.")
    .max(120, "Keep the subject under 120 characters."),
  message: z
    .string()
    .trim()
    .min(20, "Describe your request in at least 20 characters.")
    .max(2_000, "Keep the message under 2,000 characters."),
});

export const reportIssueSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  area: z.enum(["website", "pilotClient", "account", "flightPlan"]),
  severity: z.enum(["low", "normal", "high"]),
  summary: z
    .string()
    .trim()
    .min(5, "Add a summary with at least 5 characters.")
    .max(120, "Keep the summary under 120 characters."),
  description: z
    .string()
    .trim()
    .min(20, "Describe the issue in at least 20 characters.")
    .max(3_000, "Keep the description under 3,000 characters."),
  stepsToReproduce: z
    .string()
    .trim()
    .max(2_000, "Keep reproduction steps under 2,000 characters."),
});

export type ContactSupportFormValues = z.infer<typeof contactSupportSchema>;
export type ReportIssueFormValues = z.infer<typeof reportIssueSchema>;
