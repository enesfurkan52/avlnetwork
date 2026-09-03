import "server-only";

import { z } from "zod";

import type { AuthenticatedRequest } from "./auth";
import { getDatabase } from "./db";
import { HttpProblem } from "./http";

export const retentionHoldSchema = z
  .object({
    resourceType: z.enum([
      "support_ticket",
      "ticket_attachment",
      "audit",
      "registration_review",
    ]),
    resourceId: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(/^[A-Za-z0-9:_-]+$/),
    reason: z.string().trim().min(10).max(500),
    expiresAt: z.coerce.date(),
  })
  .superRefine((value, context) => {
    const now = Date.now();
    const expiry = value.expiresAt.getTime();
    if (expiry <= now + 60_000)
      context.addIssue({
        code: "custom",
        path: ["expiresAt"],
        message: "The hold must expire in the future.",
      });
    if (expiry > now + 10 * 365 * 24 * 60 * 60_000)
      context.addIssue({
        code: "custom",
        path: ["expiresAt"],
        message: "A retention hold cannot exceed ten years.",
      });
  });

export const retentionHoldReleaseSchema = z.object({
  reason: z.string().trim().min(10).max(500),
});

export function listRetentionHolds() {
  return getDatabase().retentionHold.findMany({
    orderBy: [{ releasedAt: "asc" }, { createdAt: "desc" }],
    take: 200,
  });
}

export function createRetentionHold(
  auth: AuthenticatedRequest,
  input: z.infer<typeof retentionHoldSchema>,
) {
  return getDatabase().$transaction(async (transaction) => {
    const existing = await transaction.retentionHold.findFirst({
      where: {
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        releasedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    if (existing)
      throw new HttpProblem(
        409,
        "Retention hold exists",
        "This resource already has an active retention hold.",
      );
    const hold = await transaction.retentionHold.create({
      data: {
        ...input,
        createdById: auth.user.id,
      },
    });
    await transaction.auditLog.create({
      data: {
        userId: auth.user.id,
        sessionId: auth.session.id,
        event: "ADMIN_RETENTION_HOLD_CREATED",
        outcome: "SUCCESS",
        metadata: {
          holdId: hold.id,
          resourceType: hold.resourceType,
          resourceId: hold.resourceId,
          reason: hold.reason,
          startsAt: hold.startsAt.toISOString(),
          expiresAt: hold.expiresAt.toISOString(),
        },
      },
    });
    return hold;
  });
}

export function releaseRetentionHold(
  auth: AuthenticatedRequest,
  id: string,
  input: z.infer<typeof retentionHoldReleaseSchema>,
) {
  return getDatabase().$transaction(async (transaction) => {
    const current = await transaction.retentionHold.findUnique({
      where: { id },
    });
    if (!current)
      throw new HttpProblem(
        404,
        "Retention hold not found",
        "The retention hold does not exist.",
      );
    if (current.releasedAt)
      throw new HttpProblem(
        409,
        "Retention hold released",
        "This retention hold has already been released.",
      );
    const hold = await transaction.retentionHold.update({
      where: { id },
      data: { releasedAt: new Date(), releasedById: auth.user.id },
    });
    await transaction.auditLog.create({
      data: {
        userId: auth.user.id,
        sessionId: auth.session.id,
        event: "ADMIN_RETENTION_HOLD_RELEASED",
        outcome: "SUCCESS",
        metadata: {
          holdId: hold.id,
          resourceType: hold.resourceType,
          resourceId: hold.resourceId,
          releaseReason: input.reason,
        },
      },
    });
    return hold;
  });
}
