import "server-only";

import { z } from "zod";

import {
  NotificationCategory,
  NotificationImportance,
  NotificationSource,
  SupportTicketStatus,
  TicketEventType,
  UserRole,
} from "@/generated/prisma/client";

import type { AuthenticatedRequest } from "./auth";
import { getDatabase } from "./db";
import { HttpProblem } from "./http";
import { createInAppNotification } from "./notifications";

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

export const ticketMergeSchema = z.object({
  targetTicketId: z.string().uuid(),
  revision: z.number().int().positive(),
  reason: cleanText(5, 500),
});

export const ticketTagMutationSchema = z.object({
  tagId: z.string().uuid(),
  action: z.enum(["add", "remove"]),
  revision: z.number().int().positive(),
});

export const ticketTagSchema = z.object({
  name: cleanText(2, 40),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/),
});

export const ticketMacroSchema = z.object({
  title: cleanText(2, 80),
  body: cleanText(2, 4000),
});

function sameRequester(
  source: { userId: string | null; requesterEmail: string },
  target: { userId: string | null; requesterEmail: string },
) {
  if (source.userId && target.userId) return source.userId === target.userId;
  return source.requesterEmail === target.requesterEmail;
}

export async function mergeSupportTicket(
  auth: AuthenticatedRequest,
  ticketId: string,
  input: z.infer<typeof ticketMergeSchema>,
) {
  if (ticketId === input.targetTicketId)
    throw new HttpProblem(
      422,
      "Invalid merge target",
      "A ticket cannot be merged into itself.",
    );
  return getDatabase().$transaction(async (transaction) => {
    const [source, target] = await Promise.all([
      transaction.supportTicket.findUnique({ where: { id: ticketId } }),
      transaction.supportTicket.findUnique({
        where: { id: input.targetTicketId },
      }),
    ]);
    if (!source || !target)
      throw new HttpProblem(
        404,
        "Ticket not found",
        "The source or target ticket no longer exists.",
      );
    if (source.revision !== input.revision)
      throw new HttpProblem(
        409,
        "Ticket changed",
        "Refresh the ticket before merging it.",
      );
    if (
      source.status === SupportTicketStatus.MERGED ||
      target.status === SupportTicketStatus.MERGED
    )
      throw new HttpProblem(
        409,
        "Ticket already merged",
        "Merged tickets cannot be merge targets.",
      );
    if (!sameRequester(source, target))
      throw new HttpProblem(
        422,
        "Requester mismatch",
        "Only tickets belonging to the same requester can be merged.",
      );
    const updated = await transaction.supportTicket.update({
      where: { id: source.id },
      data: {
        status: SupportTicketStatus.MERGED,
        mergedIntoId: target.id,
        revision: { increment: 1 },
        resolvedAt: new Date(),
      },
    });
    const event = await transaction.ticketEvent.create({
      data: {
        ticketId: source.id,
        actorUserId: auth.user.id,
        type: TicketEventType.MERGED,
        snapshot: {
          targetTicketId: target.id,
          targetReference: target.reference,
          reason: input.reason,
          revision: updated.revision,
        },
      },
    });
    await transaction.auditLog.create({
      data: {
        userId: auth.user.id,
        sessionId: auth.session.id,
        event: "ADMIN_SUPPORT_TICKET_MERGED",
        outcome: "SUCCESS",
        metadata: {
          ticketId: source.id,
          targetTicketId: target.id,
          reason: input.reason,
        },
      },
    });
    if (source.userId)
      await createInAppNotification(transaction, {
        recipientUserId: source.userId,
        sourceType: NotificationSource.SUPPORT_TICKET,
        sourceId: event.id,
        category: NotificationCategory.SUPPORT,
        importance: NotificationImportance.IMPORTANT,
        title: "Support tickets merged",
        description: `Your request continues under ${target.reference}.`,
        href: `/support/tickets/${target.id}`,
      });
    return updated;
  });
}

export async function mutateSupportTicketTag(
  auth: AuthenticatedRequest,
  ticketId: string,
  input: z.infer<typeof ticketTagMutationSchema>,
) {
  return getDatabase().$transaction(async (transaction) => {
    const ticket = await transaction.supportTicket.findUnique({
      where: { id: ticketId },
      select: { id: true, revision: true, status: true },
    });
    if (!ticket)
      throw new HttpProblem(
        404,
        "Ticket not found",
        "The ticket does not exist.",
      );
    if (ticket.revision !== input.revision)
      throw new HttpProblem(
        409,
        "Ticket changed",
        "Refresh the ticket before changing its tags.",
      );
    if (ticket.status === SupportTicketStatus.MERGED)
      throw new HttpProblem(
        409,
        "Ticket merged",
        "Merged tickets are read-only.",
      );
    const tag = await transaction.ticketTag.findUnique({
      where: { id: input.tagId },
      select: { id: true, name: true },
    });
    if (!tag)
      throw new HttpProblem(404, "Tag not found", "The tag does not exist.");
    if (input.action === "add")
      await transaction.supportTicketTag.upsert({
        where: { ticketId_tagId: { ticketId, tagId: tag.id } },
        create: { ticketId, tagId: tag.id },
        update: {},
      });
    else
      await transaction.supportTicketTag.deleteMany({
        where: { ticketId, tagId: tag.id },
      });
    const updated = await transaction.supportTicket.update({
      where: { id: ticketId },
      data: { revision: { increment: 1 } },
      select: { revision: true },
    });
    await transaction.ticketEvent.create({
      data: {
        ticketId,
        actorUserId: auth.user.id,
        type:
          input.action === "add"
            ? TicketEventType.TAGGED
            : TicketEventType.UNTAGGED,
        snapshot: { tagId: tag.id, tag: tag.name, revision: updated.revision },
      },
    });
    return updated;
  });
}

export function getSupportAdminMetadata() {
  const database = getDatabase();
  return database.$transaction(async (transaction) => {
    const [tags, macros, assignees] = await Promise.all([
      transaction.ticketTag.findMany({ orderBy: { name: "asc" } }),
      transaction.ticketMacro.findMany({
        where: { active: true },
        orderBy: { title: "asc" },
      }),
      transaction.user.findMany({
        where: {
          status: "ACTIVE",
          deletedAt: null,
          role: {
            in: [
              UserRole.STAFF_ADMIN,
              UserRole.SUPER_ADMIN,
              UserRole.SUPPORT_AGENT,
            ],
          },
        },
        select: {
          id: true,
          role: true,
          profile: { select: { displayName: true, pilotNumber: true } },
        },
        orderBy: { createdAt: "asc" },
        take: 100,
      }),
    ]);
    return { tags, macros, assignees };
  });
}

export async function createSupportTag(
  auth: AuthenticatedRequest,
  input: z.infer<typeof ticketTagSchema>,
) {
  const tag = await getDatabase().ticketTag.create({
    data: { name: input.name, color: input.color.toLowerCase() },
  });
  await getDatabase().auditLog.create({
    data: {
      userId: auth.user.id,
      sessionId: auth.session.id,
      event: "ADMIN_SUPPORT_TAG_CREATED",
      outcome: "SUCCESS",
      metadata: { tagId: tag.id, name: tag.name },
    },
  });
  return tag;
}

export async function createSupportMacro(
  auth: AuthenticatedRequest,
  input: z.infer<typeof ticketMacroSchema>,
) {
  const macro = await getDatabase().ticketMacro.create({
    data: { ...input, createdById: auth.user.id, updatedById: auth.user.id },
  });
  await getDatabase().auditLog.create({
    data: {
      userId: auth.user.id,
      sessionId: auth.session.id,
      event: "ADMIN_SUPPORT_MACRO_CREATED",
      outcome: "SUCCESS",
      metadata: { macroId: macro.id, title: macro.title },
    },
  });
  return macro;
}
