import "server-only";

import { createHmac } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";

import { getServerEnvironment } from "./env";

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.entries(value as Record<string, unknown>)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
    .join(",")}}`;
}

export async function appendAccountReviewEvent(
  transaction: Prisma.TransactionClient,
  input: {
    caseId: string;
    revision: number;
    actorUserId?: string;
    event: string;
    payload?: Prisma.InputJsonObject;
  },
) {
  await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${input.caseId}))::text AS "lock"`;
  const previous = await transaction.accountReviewEvent.findFirst({
    where: { caseId: input.caseId },
    orderBy: { id: "desc" },
    select: { eventHash: true },
  });
  const createdAt = new Date();
  const previousHash = previous?.eventHash ?? null;
  const content = canonicalJson({
    caseId: input.caseId,
    revision: input.revision,
    actorUserId: input.actorUserId ?? null,
    event: input.event,
    payload: input.payload ?? null,
    previousHash,
    createdAt: createdAt.toISOString(),
  });
  const eventHash = createHmac(
    "sha256",
    getServerEnvironment().accountReviewEventHmacSecret,
  )
    .update(content)
    .digest("hex");
  return transaction.accountReviewEvent.create({
    data: {
      caseId: input.caseId,
      revision: input.revision,
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      event: input.event,
      ...(input.payload ? { payload: input.payload } : {}),
      previousHash,
      eventHash,
      createdAt,
    },
  });
}
