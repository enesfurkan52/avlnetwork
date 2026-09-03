import "server-only";

import { HttpProblem } from "./http";
import { getServerRedis } from "./redis-client";
import { createOpaqueToken, hashSecret } from "./security";

const RELEASE_SCRIPT = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
`;

export async function acquireAvlpilotSessionLock(userId: string) {
  const key = `avl:avlpilot-session-control:v1:${hashSecret(`user:${userId}`)}`;
  const token = createOpaqueToken();
  let redis;
  try {
    redis = await getServerRedis();
    const acquired = await redis.set(key, token, { NX: true, PX: 15_000 });
    if (acquired !== "OK") {
      throw new HttpProblem(
        409,
        "AVLpilot session operation in progress",
        "Wait a moment and try again.",
        undefined,
        { "Retry-After": "2" },
        { code: "avlpilot_session_operation_in_progress" },
      );
    }
  } catch (error) {
    if (error instanceof HttpProblem) throw error;
    throw new HttpProblem(
      503,
      "Security service unavailable",
      "The AVLpilot session cannot be safely changed right now.",
      undefined,
      { "Retry-After": "30" },
      { code: "avlpilot_session_lock_unavailable" },
    );
  }
  return async () => {
    try {
      await redis.eval(RELEASE_SCRIPT, { keys: [key], arguments: [token] });
    } catch {
      // A token-bound release prevents deleting another owner's lock. The
      // short TTL is the final safety net if Redis becomes unavailable here.
    }
  };
}
