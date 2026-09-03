import { createHash, randomUUID } from "node:crypto";

import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectVersionsCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { config } from "dotenv";
import { createClient } from "redis";

import { createScriptDatabase } from "./database";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const database = createScriptDatabase();
const redis = createClient({ url: required("REDIS_URL") });
redis.on("error", () => undefined);

type MetricSample = {
  at: string;
  service: string;
  metric: string;
  value: number;
  dimensions: Record<string, string>;
};

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function percentile95(values: number[]) {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] ?? null;
}

async function rollupOperationalMetrics(now: Date) {
  if (!redis.isOpen) await redis.connect();
  for await (const candidate of redis.scanIterator({
    MATCH: "avl:ops:metric:v1:*",
    COUNT: 100,
  })) {
    const key = String(candidate);
    const processingKey = `${key}:processing:${randomUUID()}`;
    try {
      await redis.rename(key, processingKey);
    } catch {
      continue;
    }
    const serialized = await redis.lRange(processingKey, 0, -1);
    const samples = serialized
      .map((value) => {
        try {
          return JSON.parse(value) as MetricSample;
        } catch {
          return null;
        }
      })
      .filter((sample): sample is MetricSample =>
        Boolean(
          sample &&
          Number.isFinite(sample.value) &&
          Number.isFinite(new Date(sample.at).getTime()),
        ),
      );
    if (samples.length) {
      const first = samples[0]!;
      const values = samples.map(({ value }) => value);
      const bucketStart = new Date(first.at);
      bucketStart.setUTCMinutes(0, 0, 0);
      const dimensionsHash = createHash("sha256")
        .update(JSON.stringify(first.dimensions))
        .digest("hex");
      const key = {
        bucketStart,
        service: first.service,
        metric: first.metric,
        dimensionsHash,
      };
      const existing = await database.operationalMetricRollup.findUnique({
        where: { bucketStart_service_metric_dimensionsHash: key },
      });
      const sampleSum = values.reduce((sum, value) => sum + value, 0);
      if (existing) {
        await database.operationalMetricRollup.update({
          where: { id: existing.id },
          data: {
            sampleCount: { increment: values.length },
            sum: { increment: sampleSum },
            minimum: Math.min(existing.minimum, ...values),
            maximum: Math.max(existing.maximum, ...values),
            // Bounded samples intentionally provide an approximate p95.
            p95: Math.max(
              existing.p95 ?? Number.NEGATIVE_INFINITY,
              percentile95(values) ?? 0,
            ),
            expiresAt: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1_000),
          },
        });
      } else {
        await database.operationalMetricRollup.create({
          data: {
            bucketStart,
            service: first.service,
            metric: first.metric,
            dimensionsHash,
            dimensions: first.dimensions,
            sampleCount: values.length,
            sum: sampleSum,
            minimum: Math.min(...values),
            maximum: Math.max(...values),
            p95: percentile95(values),
            expiresAt: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1_000),
          },
        });
      }
    }
    await redis.del(processingKey);
  }
}

let cachedStorage: ReturnType<typeof createStorage> | undefined;
function createStorage() {
  return {
    bucket: required("OBJECT_STORAGE_BUCKET"),
    client: new S3Client({
      endpoint: required("OBJECT_STORAGE_ENDPOINT"),
      region: required("OBJECT_STORAGE_REGION"),
      forcePathStyle: true,
      credentials: {
        accessKeyId: required("OBJECT_STORAGE_ACCESS_KEY_ID"),
        secretAccessKey: required("OBJECT_STORAGE_SECRET_ACCESS_KEY"),
      },
    }),
  };
}
function storage() {
  cachedStorage ??= createStorage();
  return cachedStorage;
}

async function deleteAllObjectVersions(objectKey: string) {
  const target = storage();
  let keyMarker: string | undefined;
  let versionIdMarker: string | undefined;
  do {
    const page = await target.client.send(
      new ListObjectVersionsCommand({
        Bucket: target.bucket,
        Prefix: objectKey,
        ...(keyMarker ? { KeyMarker: keyMarker } : {}),
        ...(versionIdMarker ? { VersionIdMarker: versionIdMarker } : {}),
      }),
    );
    const objects = [...(page.Versions ?? []), ...(page.DeleteMarkers ?? [])]
      .filter((value) => value.Key === objectKey && value.VersionId)
      .map((value) => ({ Key: objectKey, VersionId: value.VersionId! }));
    if (objects.length)
      await target.client.send(
        new DeleteObjectsCommand({
          Bucket: target.bucket,
          Delete: { Objects: objects, Quiet: true },
        }),
      );
    keyMarker = page.NextKeyMarker;
    versionIdMarker = page.NextVersionIdMarker;
    if (!page.IsTruncated) break;
  } while (keyMarker);
  await target.client.send(
    new DeleteObjectCommand({ Bucket: target.bucket, Key: objectKey }),
  );
}

async function hasActiveHold(
  resourceType: "support_ticket" | "ticket_attachment",
  resourceId: string,
  now: Date,
) {
  return Boolean(
    await database.retentionHold.findFirst({
      where: {
        resourceType,
        resourceId,
        releasedAt: null,
        expiresAt: { gt: now },
      },
      select: { id: true },
    }),
  );
}

async function cleanupRetention(now: Date) {
  const attachments = await database.ticketAttachment.findMany({
    where: { retentionExpiresAt: { lte: now } },
    orderBy: { retentionExpiresAt: "asc" },
    take: 100,
    include: {
      message: {
        select: {
          ticket: {
            select: {
              id: true,
              retentionHoldUntil: true,
            },
          },
        },
      },
    },
  });
  for (const attachment of attachments) {
    const ticket = attachment.message.ticket;
    if (
      (ticket.retentionHoldUntil && ticket.retentionHoldUntil > now) ||
      (await hasActiveHold("support_ticket", ticket.id, now)) ||
      (await hasActiveHold("ticket_attachment", attachment.id, now))
    )
      continue;
    await deleteAllObjectVersions(attachment.objectKey);
    await database.ticketAttachment.delete({ where: { id: attachment.id } });
  }

  const tickets = await database.supportTicket.findMany({
    where: {
      status: { in: ["CLOSED", "MERGED"] },
      retentionExpiresAt: { lte: now },
      OR: [{ retentionHoldUntil: null }, { retentionHoldUntil: { lte: now } }],
    },
    orderBy: { retentionExpiresAt: "asc" },
    take: 100,
    select: {
      id: true,
      reference: true,
      _count: { select: { messages: true } },
    },
  });
  for (const ticket of tickets) {
    if (await hasActiveHold("support_ticket", ticket.id, now)) continue;
    const attachmentCount = await database.ticketAttachment.count({
      where: { message: { ticketId: ticket.id } },
    });
    if (attachmentCount)
      throw new Error(
        `Ticket ${ticket.reference} still has ${attachmentCount} retained attachment(s).`,
      );
    await database.$transaction(async (transaction) => {
      await transaction.supportTicket.delete({ where: { id: ticket.id } });
      await transaction.auditLog.create({
        data: {
          event: "SUPPORT_TICKET_RETENTION_DELETED",
          outcome: "SUCCESS",
          metadata: {
            ticketReference: ticket.reference,
            messageCount: ticket._count.messages,
          },
        },
      });
    });
  }

  await database.notification.deleteMany({
    where: { expiresAt: { lte: now } },
  });
  await database.operationalMetricRollup.deleteMany({
    where: { expiresAt: { lte: now } },
  });
  await database.retentionHold.updateMany({
    where: { releasedAt: null, expiresAt: { lte: now } },
    data: { releasedAt: now },
  });
}

async function main() {
  try {
    const now = new Date();
    await rollupOperationalMetrics(now);
    await cleanupRetention(now);
    console.log("Operational rollup and retention cleanup completed.");
  } finally {
    if (redis.isOpen) await redis.quit();
    await database.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Operations maintenance failed.",
  );
  process.exitCode = 1;
});
