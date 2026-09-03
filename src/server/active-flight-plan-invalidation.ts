import { ACTIVE_FLIGHT_PLAN_CHANNEL, getRedis } from "@/realtime/network-state";

export const ACTIVE_FLIGHT_PLAN_CACHE_PREFIX = "avl:active-flight-plan:v1:";

export function activeFlightPlanCacheKey(userId: string): string {
  return `${ACTIVE_FLIGHT_PLAN_CACHE_PREFIX}${userId}`;
}

export async function invalidateActiveFlightPlanCache(
  userId: string,
): Promise<void> {
  const redis = await getRedis();
  await redis
    .multi()
    .del(activeFlightPlanCacheKey(userId))
    .publish(
      ACTIVE_FLIGHT_PLAN_CHANNEL,
      JSON.stringify({ type: "active_plan_changed", userId }),
    )
    .exec();
}
