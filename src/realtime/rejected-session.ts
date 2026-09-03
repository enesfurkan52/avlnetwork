import { endNetworkSession } from "./network-state";

export async function cleanupRejectedNetworkSession(
  networkSessionId: string,
  reason: string,
): Promise<void> {
  await endNetworkSession(networkSessionId, reason);
}
