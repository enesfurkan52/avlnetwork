import { createHash } from "node:crypto";

import { createClient, type RedisClientType } from "redis";

const MAX_SERIES = 64;
const MAX_PENDING_SAMPLES = 256;
const REDIS_TTL_SECONDS = 2 * 24 * 60 * 60;

type Sample = {
  at: string;
  service: string;
  metric: string;
  value: number;
  dimensions: Record<string, string>;
};

const pending = new Map<string, Sample[]>();
let redisPromise: Promise<RedisClientType> | undefined;
let flushPromise: Promise<void> | undefined;

function canonicalDimensions(dimensions: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(dimensions)
      .filter(([key, value]) => key.length <= 32 && value.length <= 120)
      .sort(([left], [right]) => left.localeCompare(right))
      .slice(0, 8),
  );
}

function seriesKey(sample: Sample) {
  const bucket = sample.at.slice(0, 13).replaceAll(/[-T:]/g, "");
  const digest = createHash("sha256")
    .update(JSON.stringify(sample.dimensions))
    .digest("hex");
  return `avl:ops:metric:v1:${bucket}:${sample.service}:${sample.metric}:${digest}`;
}

async function redis() {
  const url = process.env.REDIS_URL?.trim();
  if (!url) throw new Error("REDIS_URL is unavailable.");
  redisPromise ??= (async () => {
    const client = createClient({ url });
    client.on("error", () => undefined);
    await client.connect();
    return client as RedisClientType;
  })();
  return redisPromise;
}

export function recordOperationalMetric(
  service: string,
  metric: string,
  value: number,
  dimensions: Record<string, string> = {},
) {
  if (
    !Number.isFinite(value) ||
    !/^[a-z0-9_-]{2,32}$/i.test(service) ||
    !/^[a-z0-9_.-]{2,80}$/i.test(metric)
  )
    return;
  const sample: Sample = {
    at: new Date().toISOString(),
    service,
    metric,
    value,
    dimensions: canonicalDimensions(dimensions),
  };
  const key = seriesKey(sample);
  if (!pending.has(key) && pending.size >= MAX_SERIES) return;
  const samples = pending.get(key) ?? [];
  if (samples.length < MAX_PENDING_SAMPLES) samples.push(sample);
  pending.set(key, samples);
  const total = [...pending.values()].reduce(
    (count, values) => count + values.length,
    0,
  );
  if (total >= 32) void flushOperationalMetrics();
}

export async function flushOperationalMetrics() {
  if (flushPromise) return flushPromise;
  const snapshot = new Map(pending);
  if (!snapshot.size) return;
  pending.clear();
  flushPromise = (async () => {
    try {
      const client = await redis();
      const transaction = client.multi();
      for (const [key, samples] of snapshot) {
        transaction.rPush(
          key,
          samples.map((sample) => JSON.stringify(sample)),
        );
        transaction.lTrim(key, -MAX_PENDING_SAMPLES, -1);
        transaction.expire(key, REDIS_TTL_SECONDS);
      }
      await transaction.exec();
    } catch {
      for (const [key, samples] of snapshot) {
        if (!pending.has(key) && pending.size >= MAX_SERIES) continue;
        const current = pending.get(key) ?? [];
        pending.set(key, [...samples, ...current].slice(-MAX_PENDING_SAMPLES));
      }
    } finally {
      flushPromise = undefined;
    }
  })();
  return flushPromise;
}
