import { createHash, createHmac } from "node:crypto";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";

import { createScriptDatabase } from "./database";

const DAY = 24 * 60 * 60 * 1_000;
const database = createScriptDatabase();

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.entries(value as Record<string, unknown>)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
    .join(",")}}`;
}

async function appendExpiryEvent(
  transaction: Parameters<Parameters<typeof database.$transaction>[0]>[0],
  reviewCase: { id: string; revision: number },
  now: Date,
) {
  await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${reviewCase.id}))::text AS "lock"`;
  const previous = await transaction.accountReviewEvent.findFirst({
    where: { caseId: reviewCase.id },
    orderBy: { id: "desc" },
    select: { eventHash: true },
  });
  const previousHash = previous?.eventHash ?? null;
  const content = canonicalJson({
    caseId: reviewCase.id,
    revision: reviewCase.revision,
    actorUserId: null,
    event: "CASE_EXPIRED",
    payload: null,
    previousHash,
    createdAt: now.toISOString(),
  });
  const eventHash = createHmac(
    "sha256",
    required("ACCOUNT_REVIEW_EVENT_HMAC_SECRET"),
  )
    .update(content)
    .digest("hex");
  await transaction.accountReviewEvent.create({
    data: {
      caseId: reviewCase.id,
      revision: reviewCase.revision,
      event: "CASE_EXPIRED",
      previousHash,
      eventHash,
      createdAt: now,
    },
  });
}

async function cleanup(now: Date) {
  await database.$transaction(async (transaction) => {
    await transaction.breakGlassActivation.updateMany({
      where: { status: "PENDING_REVIEW", reviewDueAt: { lte: now } },
      data: { status: "OVERDUE" },
    });
    const expiredCases = await transaction.duplicateReviewCase.findMany({
      where: { status: "OPEN", expiresAt: { lte: now } },
      include: { application: true },
    });
    for (const reviewCase of expiredCases) {
      await transaction.duplicateReviewCase.update({
        where: { id: reviewCase.id },
        data: { status: "EXPIRED", closedAt: now },
      });
      if (reviewCase.application.status === "REVIEW_REQUIRED") {
        await transaction.registrationApplication.update({
          where: { id: reviewCase.applicationId },
          data: { status: "EXPIRED", passwordHash: null, resolvedAt: now },
        });
        await transaction.registrationVerificationToken.deleteMany({
          where: { applicationId: reviewCase.applicationId },
        });
      }
      await transaction.riskSignal.updateMany({
        where: { applicationId: reviewCase.applicationId },
        data: { reviewHold: false },
      });
      await appendExpiryEvent(transaction, reviewCase, now);
    }
    const expired = await transaction.registrationApplication.findMany({
      where: {
        expiresAt: { lte: now },
        status: { in: ["PENDING_VERIFICATION", "REVIEW_REQUIRED"] },
      },
      select: { id: true },
    });
    const ids = expired.map(({ id }) => id);
    if (ids.length) {
      await transaction.registrationApplication.updateMany({
        where: { id: { in: ids } },
        data: { status: "EXPIRED", passwordHash: null, resolvedAt: now },
      });
      await transaction.duplicateReviewCase.updateMany({
        where: { applicationId: { in: ids }, status: "OPEN" },
        data: { status: "EXPIRED", closedAt: now },
      });
      await transaction.registrationVerificationToken.deleteMany({
        where: { applicationId: { in: ids } },
      });
    }
    await transaction.registrationVerificationToken.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    await transaction.riskSignal.deleteMany({
      where: {
        expiresAt: { lte: now },
        OR: [
          { reviewHold: false },
          { application: { reviewCase: { status: { not: "OPEN" } } } },
        ],
      },
    });
  });
}

async function alertOverdueBreakGlass(now: Date) {
  const overdue = await database.breakGlassActivation.findMany({
    where: { status: "PENDING_REVIEW", reviewDueAt: { lte: now } },
    select: { id: true, caseId: true, reviewDueAt: true },
  });
  if (!overdue.length) return;
  const topicArn = required("SECURITY_ALERTS_SNS_TOPIC_ARN");
  const client = new SNSClient({
    region: required("OBJECT_STORAGE_REGION"),
    credentials: {
      accessKeyId: required("OBJECT_STORAGE_ACCESS_KEY_ID"),
      secretAccessKey: required("OBJECT_STORAGE_SECRET_ACCESS_KEY"),
    },
  });
  for (const activation of overdue) {
    await client.send(
      new PublishCommand({
        TopicArn: topicArn,
        Subject: "AVL Network overdue break-glass review",
        Message: JSON.stringify({
          version: 1,
          event: "BREAK_GLASS_REVIEW_OVERDUE",
          occurredAt: now.toISOString(),
          activationId: activation.id,
          caseId: activation.caseId,
          reviewDueAt: activation.reviewDueAt.toISOString(),
        }),
      }),
    );
  }
}

async function exportAudit(now: Date) {
  const bucket = required("SECURITY_AUDIT_BUCKET");
  const endpoint =
    process.env.SECURITY_AUDIT_ENDPOINT?.trim() ||
    required("OBJECT_STORAGE_ENDPOINT");
  const region =
    process.env.SECURITY_AUDIT_REGION?.trim() ||
    required("OBJECT_STORAGE_REGION");
  const accessKeyId =
    process.env.SECURITY_AUDIT_ACCESS_KEY_ID?.trim() ||
    required("OBJECT_STORAGE_ACCESS_KEY_ID");
  const secretAccessKey =
    process.env.SECURITY_AUDIT_SECRET_ACCESS_KEY?.trim() ||
    required("OBJECT_STORAGE_SECRET_ACCESS_KEY");
  const start = new Date(now.getTime() - DAY);
  const events = await database.accountReviewEvent.findMany({
    where: { createdAt: { gte: start, lt: now } },
    orderBy: { id: "asc" },
  });
  const jsonl =
    events
      .map((event) =>
        JSON.stringify({
          ...event,
          id: event.id.toString(),
          createdAt: event.createdAt.toISOString(),
        }),
      )
      .join("\n") + (events.length ? "\n" : "");
  const sha256 = createHash("sha256").update(jsonl).digest("hex");
  const date = start.toISOString().slice(0, 10);
  const prefix = `account-review-audit/${date.replaceAll("-", "/")}`;
  const manifest = JSON.stringify({
    version: 1,
    periodStart: start.toISOString(),
    periodEnd: now.toISOString(),
    eventCount: events.length,
    firstEventHash: events[0]?.eventHash ?? null,
    lastEventHash: events.at(-1)?.eventHash ?? null,
    sha256,
  });
  const client = new S3Client({
    endpoint,
    region,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  });
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: `${prefix}/events.jsonl`,
      Body: jsonl,
      ContentLength: Buffer.byteLength(jsonl),
      ContentType: "application/x-ndjson",
      CacheControl: "private, no-store",
      ServerSideEncryption: "AES256",
      Metadata: { sha256 },
    }),
  );
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: `${prefix}/manifest.json`,
      Body: manifest,
      ContentLength: Buffer.byteLength(manifest),
      ContentType: "application/json",
      CacheControl: "private, no-store",
      ServerSideEncryption: "AES256",
    }),
  );
}

async function main() {
  try {
    const now = new Date();
    await exportAudit(now);
    await alertOverdueBreakGlass(now);
    await cleanup(now);
    console.log(
      "Account-security audit export and retention cleanup completed.",
    );
  } finally {
    await database.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Maintenance failed.");
  process.exitCode = 1;
});
