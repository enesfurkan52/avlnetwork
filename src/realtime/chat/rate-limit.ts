import { getRedis } from "../network-state";

const TOKEN_BUCKET_SCRIPT = `
local nowParts = redis.call("TIME")
local nowMs = (tonumber(nowParts[1]) * 1000) + math.floor(tonumber(nowParts[2]) / 1000)
local capacity = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])
local scale = 1000
local refillPerMsScaled = (capacity * scale) / windowMs
local values = redis.call("HMGET", KEYS[1], "tokens", "updatedAt")
local tokens = tonumber(values[1])
local updatedAt = tonumber(values[2])
if not tokens or not updatedAt then
  tokens = capacity * scale
  updatedAt = nowMs
else
  tokens = math.min(capacity * scale, tokens + ((nowMs - updatedAt) * refillPerMsScaled))
end
local allowed = 0
local retryAfterMs = 0
if tokens >= scale then
  tokens = tokens - scale
  allowed = 1
else
  retryAfterMs = math.ceil((scale - tokens) / refillPerMsScaled)
end
redis.call("HSET", KEYS[1], "tokens", tokens, "updatedAt", nowMs)
redis.call("PEXPIRE", KEYS[1], math.ceil(windowMs * 2))
return { allowed, retryAfterMs }
`;

export const CHAT_RATE = {
  frequencyBurst: { limit: 5, windowMs: 10_000 },
  frequencySustained: { limit: 20, windowMs: 60_000 },
  dmBurst: { limit: 3, windowMs: 10_000 },
  dmSustained: { limit: 15, windowMs: 60_000 },
  duplicateCooldownMs: 5_000,
  idempotencyTtlMs: 120_000,
} as const;

async function consumeBucket(
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean; retryAfterMs: number }> {
  const redis = await getRedis();
  const result = await redis.eval(TOKEN_BUCKET_SCRIPT, {
    keys: [key],
    arguments: [String(limit), String(windowMs)],
  });
  const values = Array.isArray(result) ? result.map(Number) : [];
  return {
    allowed: values[0] === 1,
    retryAfterMs: Math.max(0, values[1] || 0),
  };
}

export async function enforceChatRateLimits(
  sessionId: string,
  channel: "frequency" | "dm",
): Promise<{ ok: true } | { ok: false; retryAfterMs: number }> {
  const burst =
    channel === "frequency" ? CHAT_RATE.frequencyBurst : CHAT_RATE.dmBurst;
  const sustained =
    channel === "frequency"
      ? CHAT_RATE.frequencySustained
      : CHAT_RATE.dmSustained;
  const first = await consumeBucket(
    `avl:chat:rate:v1:${channel}:burst:${sessionId}`,
    burst.limit,
    burst.windowMs,
  );
  if (!first.allowed) return { ok: false, retryAfterMs: first.retryAfterMs };
  const second = await consumeBucket(
    `avl:chat:rate:v1:${channel}:sustained:${sessionId}`,
    sustained.limit,
    sustained.windowMs,
  );
  if (!second.allowed) return { ok: false, retryAfterMs: second.retryAfterMs };
  return { ok: true };
}

export async function checkDuplicateText(
  sessionId: string,
  channel: string,
  normalizedText: string,
): Promise<boolean> {
  const redis = await getRedis();
  const key = `avl:chat:dup:v1:${sessionId}:${channel}:${normalizedText.slice(0, 128)}`;
  const set = await redis.set(key, "1", {
    NX: true,
    PX: CHAT_RATE.duplicateCooldownMs,
  });
  return set === null;
}

export async function claimClientMessageId(
  sessionId: string,
  clientMessageId: string,
): Promise<{ fresh: boolean; existingMessageId?: string }> {
  const redis = await getRedis();
  const key = `avl:chat:idem:v1:${sessionId}:${clientMessageId}`;
  const existing = await redis.get(key);
  if (existing) return { fresh: false, existingMessageId: existing };
  const reserved = await redis.set(key, "pending", {
    NX: true,
    PX: CHAT_RATE.idempotencyTtlMs,
  });
  if (reserved === null) {
    const raced = await redis.get(key);
    return { fresh: false, existingMessageId: raced ?? "pending" };
  }
  return { fresh: true };
}

export async function storeClientMessageId(
  sessionId: string,
  clientMessageId: string,
  messageId: string,
): Promise<void> {
  const redis = await getRedis();
  await redis.set(
    `avl:chat:idem:v1:${sessionId}:${clientMessageId}`,
    messageId,
    {
      PX: CHAT_RATE.idempotencyTtlMs,
    },
  );
}

export async function releasePendingClientMessageId(
  sessionId: string,
  clientMessageId: string,
): Promise<void> {
  const redis = await getRedis();
  const key = `avl:chat:idem:v1:${sessionId}:${clientMessageId}`;
  await redis.eval(
    `if redis.call("GET", KEYS[1]) == "pending" then
       return redis.call("DEL", KEYS[1])
     end
     return 0`,
    { keys: [key], arguments: [] },
  );
}
