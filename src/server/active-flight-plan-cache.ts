import "server-only";

import { createHash } from "node:crypto";

import type { FlightPlanDto } from "@/contracts";
import { getRedis } from "@/realtime/network-state";
import {
  activeFlightPlanCacheKey,
  invalidateActiveFlightPlanCache,
} from "./active-flight-plan-invalidation";

const TTL_SECONDS = 45;

export { invalidateActiveFlightPlanCache };

interface CachedActivePlan {
  plan: FlightPlanDto | null;
  etag: string;
}

export function activeFlightPlanEtag(plan: FlightPlanDto | null): string {
  const identity = plan
    ? [
        plan.id,
        plan.status,
        plan.updatedAtUtc,
        plan.callsign,
        plan.aircraftIcao,
        plan.airlineIcao ?? "",
        plan.departure,
        plan.destination,
      ].join(":")
    : "none";
  return `"${createHash("sha256").update(identity).digest("base64url")}"`;
}

export async function getCachedActiveFlightPlan(
  userId: string,
  loader: () => Promise<FlightPlanDto | null>,
): Promise<CachedActivePlan> {
  const redis = await getRedis();
  const key = activeFlightPlanCacheKey(userId);
  const cached = await redis.get(key);
  if (cached) {
    try {
      return JSON.parse(cached) as CachedActivePlan;
    } catch {
      await redis.del(key);
    }
  }
  const plan = await loader();
  const value = { plan, etag: activeFlightPlanEtag(plan) };
  // NX avoids a slow loader resurrecting a snapshot after invalidate.
  const created = await redis.set(key, JSON.stringify(value), {
    EX: TTL_SECONDS,
    NX: true,
  });
  if (created === null) {
    const again = await redis.get(key);
    if (again) {
      try {
        return JSON.parse(again) as CachedActivePlan;
      } catch {
        await redis.del(key);
      }
    }
  }
  return value;
}
