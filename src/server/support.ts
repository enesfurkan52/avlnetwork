import "server-only";

import { randomBytes } from "node:crypto";

import { z } from "zod";

import type {
  ContactSupportRequest,
  PagedResult,
  ReportIssueRequest,
  SupportTicketDto,
} from "@/contracts";
import {
  FaqCategory,
  SupportTicketSeverity,
  SupportTicketStatus,
  SupportTicketType,
  TicketEventType,
} from "@/generated/prisma/client";

import { writeAudit } from "./audit";
import { authenticateRequest } from "./auth";
import { getDatabase } from "./db";
import { HttpProblem } from "./http";
import { enforceRateLimit } from "./rate-limit";
import { normalizeEmail } from "./security";

const HOUR = 60 * 60 * 1000;
const cleanText = (minimum: number, maximum: number) =>
  z
    .string()
    .trim()
    .min(minimum)
    .max(maximum)
    .refine(
      (value) => !/<\/?[a-z][^>]*>|javascript\s*:|on\w+\s*=/i.test(value),
      "Markup is not allowed.",
    );

export const contactSupportSchema = z.object({
  name: cleanText(2, 80),
  email: z.email(),
  category: z.enum([
    "account",
    "pilotClient",
    "flightOperations",
    "rules",
    "technical",
  ]),
  subject: cleanText(3, 160),
  message: cleanText(10, 8000),
});

export const reportIssueSchema = z.object({
  name: cleanText(2, 80),
  email: z.email(),
  area: z.enum(["website", "pilotClient", "account", "flightPlan"]),
  severity: z.enum(["low", "normal", "high"]),
  summary: cleanText(3, 160),
  description: cleanText(10, 8000),
  stepsToReproduce: cleanText(1, 4000).nullable(),
});

const categoryToDatabase = {
  account: FaqCategory.ACCOUNT,
  pilotClient: FaqCategory.PILOT_CLIENT,
  flightOperations: FaqCategory.FLIGHT_OPERATIONS,
  rules: FaqCategory.RULES,
  technical: FaqCategory.TECHNICAL,
} as const;

const statusFromDatabase = {
  [SupportTicketStatus.OPEN]: "open",
  [SupportTicketStatus.IN_PROGRESS]: "inProgress",
  [SupportTicketStatus.WAITING_USER]: "waitingUser",
  [SupportTicketStatus.WAITING_STAFF]: "waitingStaff",
  [SupportTicketStatus.RESOLVED]: "resolved",
  [SupportTicketStatus.CLOSED]: "closed",
  [SupportTicketStatus.MERGED]: "merged",
} as const;

const severityFromDatabase = {
  [SupportTicketSeverity.LOW]: "low",
  [SupportTicketSeverity.NORMAL]: "normal",
  [SupportTicketSeverity.HIGH]: "high",
} as const;

function toTicketDto(ticket: {
  id: string;
  reference: string;
  type: SupportTicketType;
  subject: string;
  status: SupportTicketStatus;
  severity: SupportTicketSeverity;
  createdAt: Date;
  updatedAt: Date;
}): SupportTicketDto {
  return {
    id: ticket.id,
    reference: ticket.reference,
    type: ticket.type === SupportTicketType.CONTACT ? "contact" : "issue",
    subject: ticket.subject,
    status: statusFromDatabase[ticket.status],
    severity: severityFromDatabase[ticket.severity],
    createdAtUtc: ticket.createdAt.toISOString(),
    updatedAtUtc: ticket.updatedAt.toISOString(),
  };
}

function ticketReference(): string {
  const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  const random = randomBytes(8);
  let suffix = "";
  for (const value of random) suffix += alphabet[value % alphabet.length];
  const month = new Date().toISOString().slice(0, 7).replace("-", "");
  return `AVL-${month}-${suffix}`;
}

function ticketServiceTargets(
  severity: SupportTicketSeverity,
  now = new Date(),
) {
  const firstResponseHours =
    severity === SupportTicketSeverity.HIGH
      ? 8
      : severity === SupportTicketSeverity.LOW
        ? 48
        : 24;
  const resolutionHours =
    severity === SupportTicketSeverity.HIGH
      ? 72
      : severity === SupportTicketSeverity.LOW
        ? 240
        : 120;
  return {
    firstResponseDueAt: new Date(now.getTime() + firstResponseHours * HOUR),
    resolutionDueAt: new Date(now.getTime() + resolutionHours * HOUR),
  };
}

async function optionalUserId(request: Request): Promise<string | undefined> {
  try {
    return (await authenticateRequest(request, ["web"])).user.id;
  } catch (error) {
    if (error instanceof HttpProblem && error.status === 401) return undefined;
    throw error;
  }
}

async function enforceSupportLimits(ip: string, email: string) {
  await Promise.all([
    enforceRateLimit("support:ip", ip, 5, HOUR, {
      event: "SUPPORT_RATE_LIMITED",
    }),
    enforceRateLimit("support:email", email, 3, HOUR, {
      event: "SUPPORT_RATE_LIMITED",
    }),
  ]);
}

async function createTicket(
  request: Request,
  ip: string,
  input: ContactSupportRequest | ReportIssueRequest,
): Promise<SupportTicketDto> {
  const email = normalizeEmail(input.email);
  await enforceSupportLimits(ip, email);
  const userId = await optionalUserId(request);
  const isIssue = "description" in input;
  const database = getDatabase();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const ticket = await database.supportTicket.create({
        data: {
          reference: ticketReference(),
          ...(userId ? { userId } : {}),
          requesterName: input.name.trim().normalize("NFKC"),
          requesterEmail: email,
          type: isIssue ? SupportTicketType.ISSUE : SupportTicketType.CONTACT,
          category: isIssue ? null : categoryToDatabase[input.category],
          area: isIssue ? input.area : null,
          severity: isIssue
            ? SupportTicketSeverity[
                input.severity.toUpperCase() as keyof typeof SupportTicketSeverity
              ]
            : SupportTicketSeverity.NORMAL,
          ...ticketServiceTargets(
            isIssue
              ? SupportTicketSeverity[
                  input.severity.toUpperCase() as keyof typeof SupportTicketSeverity
                ]
              : SupportTicketSeverity.NORMAL,
          ),
          subject: isIssue ? input.summary : input.subject,
          body: isIssue ? input.description : input.message,
          stepsToReproduce: isIssue ? input.stepsToReproduce : null,
          messages: {
            create: {
              ...(userId ? { authorUserId: userId } : {}),
              body: isIssue ? input.description : input.message,
            },
          },
          events: {
            create: {
              ...(userId ? { actorUserId: userId } : {}),
              type: TicketEventType.CREATED,
              snapshot: {
                source: "public_support",
                authenticated: Boolean(userId),
              },
            },
          },
        },
      });
      await writeAudit({
        event: "SUPPORT_TICKET_CREATED",
        outcome: "SUCCESS",
        ...(userId ? { userId } : {}),
        ip,
        metadata: {
          ticketId: ticket.id,
          reference: ticket.reference,
          type: ticket.type,
          severity: ticket.severity,
        },
      });
      return toTicketDto(ticket);
    } catch (error) {
      if (!(
        typeof error === "object" &&
        error &&
        "code" in error &&
        error.code === "P2002"
      ))
        throw error;
    }
  }
  throw new HttpProblem(
    503,
    "Ticket service unavailable",
    "A support reference could not be allocated.",
  );
}

export function createContactTicket(
  request: Request,
  ip: string,
  input: ContactSupportRequest,
) {
  return createTicket(request, ip, input);
}

export function createIssueTicket(
  request: Request,
  ip: string,
  input: ReportIssueRequest,
) {
  return createTicket(request, ip, input);
}

export async function getUserTickets(
  userId: string,
  pageInput = 1,
  pageSizeInput = 20,
): Promise<PagedResult<SupportTicketDto>> {
  const page = Math.max(1, Math.floor(pageInput));
  const pageSize = Math.min(50, Math.max(1, Math.floor(pageSizeInput)));
  const database = getDatabase();
  const where = { userId };
  const [tickets, totalCount] = await database.$transaction([
    database.supportTicket.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    database.supportTicket.count({ where }),
  ]);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  return {
    items: tickets.map(toTicketDto),
    page,
    pageSize,
    totalCount,
    totalPages,
    hasPreviousPage: page > 1,
    hasNextPage: page < totalPages,
  };
}
