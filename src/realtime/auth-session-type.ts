import { SessionClientType } from "@/generated/prisma/client";

export type RealtimeRole = "network" | "radar" | "control";

/**
 * Network and control sockets are both authenticated by an AVLpilot session.
 * Radar is the only realtime role backed by the browser session.
 */
export function sessionClientTypeForRealtimeRole(
  role: RealtimeRole,
): SessionClientType {
  return role === "radar" ? SessionClientType.WEB : SessionClientType.AVLPILOT;
}
