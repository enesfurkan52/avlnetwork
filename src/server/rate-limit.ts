import "server-only";

import { getDatabase } from "./db";
import { HttpProblem } from "./http";
import { getServerRedis } from "./redis-client";
import { hashSecret } from "./security";

interface RateLimitOptions {
  event?: string;
  title?: string;
  detail?: string;
  userId?: string;
  sessionId?: string;
}

// Redis executes this token-bucket update atomically. Redis TIME is used so
// callers cannot influence the clock. Values are scaled by 1,000 because Lua
// number serialization differs between Redis versions.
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

export async function enforceRateLimit(
  scope: string,
  identifier: string,
  limit: number,
  windowMs: number,
  options: RateLimitOptions = {},
): Promise<void> {
  const key = hashSecret(`${scope}:${identifier}`);
  let result: unknown;
  try {
    result = await (
      await getServerRedis()
    ).eval(TOKEN_BUCKET_SCRIPT, {
      keys: [`avl:rate-limit:v2:${key}`],
      arguments: [String(limit), String(windowMs)],
    });
  } catch {
    throw new HttpProblem(
      503,
      "Security service unavailable",
      "The request cannot be safely processed right now. Try again shortly.",
      undefined,
      { "Retry-After": "30" },
    );
  }

  const values = Array.isArray(result) ? result.map(Number) : [];
  if (values[0] !== 1) {
    const redis = await getServerRedis();
    const auditKey = `avl:rate-limit:audit:v2:${key}`;
    const shouldAudit = await redis.set(auditKey, "1", {
      NX: true,
      PX: windowMs,
    });
    if (shouldAudit) {
      await getDatabase().auditLog.create({
        data: {
          event: options.event ?? "AUTH_RATE_LIMITED",
          outcome: "DENIED",
          ...(options.userId ? { userId: options.userId } : {}),
          ...(options.sessionId ? { sessionId: options.sessionId } : {}),
          metadata: {
            scope,
            identifierHash: hashSecret(`rate-identifier:${identifier}`),
          },
        },
      });
    }
    const retryAfter = Math.max(1, Math.ceil((values[1] || 1_000) / 1_000));
    throw new HttpProblem(
      429,
      options.title ?? "Too many requests",
      options.detail ?? "Wait before trying this authentication action again.",
      undefined,
      { "Retry-After": retryAfter.toString() },
    );
  }
}
