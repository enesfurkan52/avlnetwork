import "server-only";

import { randomUUID } from "node:crypto";

import sharp from "sharp";

import {
  NotificationCategory,
  NotificationImportance,
  NotificationSource,
  SupportTicketStatus,
  TicketEventType,
  UserRole,
} from "@/generated/prisma/client";

import { hasAdminPermission } from "./admin-permissions";
import { authenticateRequest } from "./auth";
import { getDatabase } from "./db";
import { HttpProblem } from "./http";
import {
  deleteTicketImage,
  getTicketImage,
  putTicketImage,
} from "./ticket-storage";
import { createInAppNotification } from "./notifications";

const MAX_ATTACHMENT_BYTES = 1024 * 1024;
const MAX_ATTACHMENTS_PER_MESSAGE = 3;
const MAX_ATTACHMENTS_PER_TICKET = 10;

interface UploadedTicketImage {
  objectKey: string;
  contentType: string;
  byteLength: number;
  width: number;
  height: number;
}

async function accessTicket(request: Request, ticketId: string) {
  const auth = await authenticateRequest(request, ["web"]);
  const ticket = await getDatabase().supportTicket.findUnique({
    where: { id: ticketId },
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
        include: { attachments: true },
      },
    },
  });
  if (!ticket)
    throw new HttpProblem(
      404,
      "Ticket not found",
      "The ticket does not exist.",
    );
  const staff = hasAdminPermission(auth.user.role, "support.manage");
  if (ticket.userId !== auth.user.id && !staff)
    throw new HttpProblem(
      403,
      "Ticket access denied",
      "You cannot access this support ticket.",
    );
  return { auth, ticket, staff };
}

export async function getTicketConversation(
  request: Request,
  ticketId: string,
) {
  const { ticket, staff } = await accessTicket(request, ticketId);
  return {
    ...ticket,
    staff,
    messages: ticket.messages
      .filter((message) => staff || !message.internal)
      .map((message) => ({
        ...message,
        attachments: message.attachments.map((attachment) => ({
          ...attachment,
          url: `/api/v1/support/tickets/${ticket.id}/attachments/${attachment.id}`,
        })),
      })),
  };
}

async function normalizeImage(file: File) {
  if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES)
    throw new HttpProblem(
      413,
      "Attachment too large",
      "Each ticket image must be 1 MB or smaller.",
    );
  const input = Buffer.from(await file.arrayBuffer());
  const image = sharp(input, {
    failOn: "warning",
    limitInputPixels: 40_000_000,
  });
  const metadata = await image.metadata();
  if (!["jpeg", "png", "webp"].includes(metadata.format ?? ""))
    throw new HttpProblem(
      415,
      "Unsupported attachment",
      "Ticket images must be JPEG, PNG, or WebP.",
    );
  if (!metadata.width || !metadata.height)
    throw new HttpProblem(
      422,
      "Invalid attachment",
      "The ticket image could not be validated.",
    );
  const contentType =
    metadata.format === "jpeg"
      ? "image/jpeg"
      : metadata.format === "png"
        ? "image/png"
        : "image/webp";
  const output =
    metadata.format === "jpeg"
      ? await image.rotate().jpeg({ quality: 86, mozjpeg: true }).toBuffer()
      : metadata.format === "png"
        ? await image.rotate().png({ compressionLevel: 9 }).toBuffer()
        : await image.rotate().webp({ quality: 86 }).toBuffer();
  if (output.byteLength > MAX_ATTACHMENT_BYTES)
    throw new HttpProblem(
      413,
      "Attachment too large",
      "The optimized ticket image exceeds 1 MB.",
    );
  return {
    body: output,
    contentType,
    width: metadata.width,
    height: metadata.height,
    extension: metadata.format === "jpeg" ? "jpg" : metadata.format!,
  };
}

export async function addTicketMessage(request: Request, ticketId: string) {
  const { auth, ticket, staff } = await accessTicket(request, ticketId);
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  const maxMultipartBytes = 4 * 1024 * 1024;
  if (
    !Number.isFinite(declaredLength) ||
    declaredLength < 0 ||
    declaredLength > maxMultipartBytes
  )
    throw new HttpProblem(
      413,
      "Request too large",
      "Ticket replies cannot exceed 4 MB in total.",
    );
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data"))
    throw new HttpProblem(
      415,
      "Unsupported media type",
      "Send ticket replies as multipart form data.",
    );
  const form = await request.formData();
  const body = String(form.get("body") ?? "").trim();
  const internal = staff && form.get("internal") === "true";
  if (body.length < 1 || body.length > 8000)
    throw new HttpProblem(
      422,
      "Invalid message",
      "Ticket messages must contain between 1 and 8000 characters.",
    );
  const files = form
    .getAll("images")
    .filter((value): value is File => value instanceof File && value.size > 0);
  if (files.length > MAX_ATTACHMENTS_PER_MESSAGE)
    throw new HttpProblem(
      422,
      "Too many attachments",
      "A ticket message can include at most three images.",
    );
  const existingCount = ticket.messages.reduce(
    (count, message) => count + message.attachments.length,
    0,
  );
  if (existingCount + files.length > MAX_ATTACHMENTS_PER_TICKET)
    throw new HttpProblem(
      422,
      "Ticket attachment limit reached",
      "A ticket can include at most ten images.",
    );
  const uploaded: UploadedTicketImage[] = [];
  try {
    for (const file of files) {
      const normalized = await normalizeImage(file);
      const objectKey = `tickets/${ticket.id}/${randomUUID()}.${normalized.extension}`;
      await putTicketImage(objectKey, normalized.body, normalized.contentType);
      uploaded.push({
        objectKey,
        contentType: normalized.contentType,
        byteLength: normalized.body.byteLength,
        width: normalized.width,
        height: normalized.height,
      });
    }
    return await persistTicketMessageWithQuota({
      ticketId,
      authorUserId: auth.user.id,
      body,
      internal,
      staff,
      uploaded,
    });
  } catch (error) {
    await Promise.allSettled(
      uploaded.map(({ objectKey }) => deleteTicketImage(objectKey)),
    );
    throw error;
  }
}

export async function persistTicketMessageWithQuota(input: {
  ticketId: string;
  authorUserId: string;
  body: string;
  internal: boolean;
  staff?: boolean;
  uploaded: UploadedTicketImage[];
}) {
  const attachmentRetentionExpiresAt = new Date(
    Date.now() + 180 * 24 * 60 * 60 * 1_000,
  );
  return getDatabase().$transaction(async (transaction) => {
    const locked = await transaction.$queryRaw<
      Array<{
        id: string;
        userId: string | null;
        assignedToId: string | null;
        status: SupportTicketStatus;
        firstRespondedAt: Date | null;
      }>
    >`
      SELECT "id", "userId", "assignedToId", "status", "firstRespondedAt"
      FROM "SupportTicket"
      WHERE "id" = CAST(${input.ticketId} AS uuid)
      FOR UPDATE
    `;
    if (locked.length !== 1)
      throw new HttpProblem(
        404,
        "Ticket not found",
        "The ticket does not exist.",
      );

    const currentAttachmentCount = await transaction.ticketAttachment.count({
      where: { message: { ticketId: input.ticketId } },
    });
    if (
      currentAttachmentCount + input.uploaded.length >
      MAX_ATTACHMENTS_PER_TICKET
    )
      throw new HttpProblem(
        422,
        "Ticket attachment limit reached",
        "A ticket can include at most ten images.",
      );

    const ticket = locked[0]!;
    if (
      ticket.status === SupportTicketStatus.CLOSED ||
      ticket.status === SupportTicketStatus.MERGED
    )
      throw new HttpProblem(
        409,
        "Ticket conversation closed",
        "This ticket can no longer accept replies.",
      );
    const message = await transaction.ticketMessage.create({
      data: {
        ticketId: input.ticketId,
        authorUserId: input.authorUserId,
        body: input.body,
        internal: input.internal,
        attachments: {
          create: input.uploaded.map((attachment) => ({
            ...attachment,
            retentionExpiresAt: attachmentRetentionExpiresAt,
          })),
        },
      },
      include: { attachments: true },
    });
    const now = new Date();
    const nextStatus = input.staff
      ? SupportTicketStatus.WAITING_USER
      : SupportTicketStatus.WAITING_STAFF;
    await transaction.supportTicket.update({
      where: { id: input.ticketId },
      data: {
        status: nextStatus,
        revision: { increment: 1 },
        ...(input.staff && !ticket.firstRespondedAt
          ? { firstRespondedAt: now }
          : {}),
        ...(nextStatus === SupportTicketStatus.WAITING_USER
          ? { staffLastReadAt: now }
          : { requesterLastReadAt: now }),
      },
    });
    await transaction.ticketEvent.create({
      data: {
        ticketId: input.ticketId,
        actorUserId: input.authorUserId,
        type: input.internal
          ? TicketEventType.INTERNAL_NOTE_ADDED
          : TicketEventType.MESSAGE_ADDED,
        snapshot: {
          messageId: message.id,
          visibility: input.internal ? "staff" : "conversation",
          attachmentCount: input.uploaded.length,
          nextStatus,
        },
      },
    });
    if (!input.internal && input.staff && ticket.userId) {
      await createInAppNotification(transaction, {
        recipientUserId: ticket.userId,
        sourceType: NotificationSource.SUPPORT_TICKET,
        sourceId: message.id,
        category: NotificationCategory.SUPPORT,
        importance: NotificationImportance.IMPORTANT,
        title: "Support ticket updated",
        description: "AVL Network Support replied to your ticket.",
        href: `/support/tickets/${input.ticketId}`,
      });
    } else if (!input.internal && !input.staff) {
      const recipients = ticket.assignedToId
        ? [{ id: ticket.assignedToId }]
        : await transaction.user.findMany({
            where: {
              status: "ACTIVE",
              deletedAt: null,
              role: {
                in: [
                  UserRole.SUPPORT_AGENT,
                  UserRole.SUPER_ADMIN,
                  UserRole.STAFF_ADMIN,
                ],
              },
            },
            select: { id: true },
            take: 20,
          });
      for (const recipient of recipients) {
        if (recipient.id === input.authorUserId) continue;
        await createInAppNotification(transaction, {
          recipientUserId: recipient.id,
          sourceType: NotificationSource.SUPPORT_TICKET,
          sourceId: message.id,
          category: NotificationCategory.SUPPORT,
          title: "Ticket reply received",
          description: "A user replied to a support ticket.",
          href: `/admin/support?ticket=${input.ticketId}`,
        });
      }
    }
    return message;
  });
}

export async function readTicketAttachment(
  request: Request,
  ticketId: string,
  attachmentId: string,
) {
  const { ticket, staff } = await accessTicket(request, ticketId);
  const attachment = ticket.messages
    .filter((message) => staff || !message.internal)
    .flatMap((message) => message.attachments)
    .find(({ id }) => id === attachmentId);
  if (!attachment)
    throw new HttpProblem(
      404,
      "Attachment not found",
      "The ticket attachment is unavailable.",
    );
  return getTicketImage(
    attachment.objectKey,
    attachment.byteLength,
    attachment.contentType,
  );
}
