import "server-only";

import { AuditOutcome, type Prisma } from "@/generated/prisma/client";

import { getDatabase } from "./db";
import { hashSecret } from "./security";

interface AuditInput {
  event: string;
  outcome: keyof typeof AuditOutcome;
  userId?: string;
  sessionId?: string;
  ip?: string;
  metadata?: Prisma.InputJsonObject;
}

type AuditDatabase = Pick<Prisma.TransactionClient, "auditLog">;

export async function writeAudit(
  input: AuditInput,
  database: AuditDatabase = getDatabase(),
): Promise<void> {
  const data: Prisma.AuditLogUncheckedCreateInput = {
    event: input.event,
    outcome: AuditOutcome[input.outcome],
    ipHash: input.ip ? hashSecret(`ip:${input.ip}`) : null,
    ...(input.userId ? { userId: input.userId } : {}),
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    ...(input.metadata ? { metadata: input.metadata } : {}),
  };
  await database.auditLog.create({
    data,
  });
}
