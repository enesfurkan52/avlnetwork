import { getRedis } from "@/realtime/network-state";

const DUTY_WINDOW_MS = 5 * 60_000;
const DUTY_KEY_TTL_SECONDS = 6 * 60;

interface DutySlice {
  txId: string;
  startedAt: number;
  endedAt: number;
}

const dutyKey = (networkSessionId: string) =>
  `avl:voice:duty:v1:${networkSessionId}`;

export function calculateDutyUsed(
  encodedSlices: readonly string[],
  now: number,
): number {
  const cutoff = now - DUTY_WINDOW_MS;
  let total = 0;
  for (const encoded of encodedSlices) {
    try {
      const slice = JSON.parse(encoded) as Partial<DutySlice>;
      if (
        !Number.isFinite(slice.startedAt) ||
        !Number.isFinite(slice.endedAt) ||
        (slice.endedAt ?? 0) <= cutoff ||
        (slice.endedAt ?? 0) <= (slice.startedAt ?? 0)
      )
        continue;
      total +=
        Math.min(now, slice.endedAt as number) -
        Math.max(cutoff, slice.startedAt as number);
    } catch {
      // Corrupt/old entries never grant extra duty time or break voice-control.
    }
  }
  return Math.max(0, Math.min(DUTY_WINDOW_MS, total));
}

export async function loadDutyUsed(
  networkSessionId: string,
  now: number,
): Promise<number> {
  const redis = await getRedis();
  const key = dutyKey(networkSessionId);
  const cutoff = now - DUTY_WINDOW_MS;
  await redis.zRemRangeByScore(key, 0, cutoff);
  return calculateDutyUsed(await redis.zRangeByScore(key, cutoff, now), now);
}

export async function recordDutySlice(
  networkSessionId: string,
  txId: string,
  startedAt: number,
  endedAt: number,
): Promise<void> {
  if (
    !Number.isFinite(startedAt) ||
    !Number.isFinite(endedAt) ||
    endedAt <= startedAt
  )
    return;
  const key = dutyKey(networkSessionId);
  const redis = await getRedis();
  await redis
    .multi()
    .zAdd(key, {
      score: endedAt,
      value: JSON.stringify({ txId, startedAt, endedAt } satisfies DutySlice),
    })
    .expire(key, DUTY_KEY_TTL_SECONDS)
    .exec();
}
