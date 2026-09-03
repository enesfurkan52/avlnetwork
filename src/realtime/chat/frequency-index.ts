import { getRedis } from "../network-state";
import { receivingFrequencyKhzList } from "./frequency";
import type { RadioStatePayload } from "../protocol";

const FREQ_KEY_PREFIX = "avl:chat:freq:v1:";
const SESSION_FREQ_KEY_PREFIX = "avl:chat:session-freq:v1:";

function freqKey(frequencyKhz: number): string {
  return `${FREQ_KEY_PREFIX}${frequencyKhz}`;
}

function sessionFreqKey(sessionId: string): string {
  return `${SESSION_FREQ_KEY_PREFIX}${sessionId}`;
}

export async function syncFrequencyMembership(
  sessionId: string,
  radio: RadioStatePayload | null | undefined,
): Promise<void> {
  const redis = await getRedis();
  const next = receivingFrequencyKhzList(radio).map(String);
  const previous = await redis.sMembers(sessionFreqKey(sessionId));
  const nextSet = new Set(next);
  const previousSet = new Set(previous);

  const pipeline = redis.multi();
  for (const khz of previous) {
    if (!nextSet.has(khz)) {
      pipeline.sRem(freqKey(Number(khz)), sessionId);
    }
  }
  for (const khz of next) {
    if (!previousSet.has(khz)) {
      pipeline.sAdd(freqKey(Number(khz)), sessionId);
    }
  }
  pipeline.del(sessionFreqKey(sessionId));
  if (next.length > 0) {
    pipeline.sAdd(sessionFreqKey(sessionId), next);
  }
  await pipeline.exec();
}

export async function clearFrequencyMembership(
  sessionId: string,
): Promise<void> {
  const redis = await getRedis();
  const previous = await redis.sMembers(sessionFreqKey(sessionId));
  if (previous.length === 0) {
    await redis.del(sessionFreqKey(sessionId));
    return;
  }
  const pipeline = redis.multi();
  for (const khz of previous) {
    pipeline.sRem(freqKey(Number(khz)), sessionId);
  }
  pipeline.del(sessionFreqKey(sessionId));
  await pipeline.exec();
}

export async function listSessionsOnFrequency(
  frequencyKhz: number,
): Promise<string[]> {
  const redis = await getRedis();
  return redis.sMembers(freqKey(frequencyKhz));
}
