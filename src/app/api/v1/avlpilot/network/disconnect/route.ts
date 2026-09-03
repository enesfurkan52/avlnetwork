import { authenticateRequest } from "@/server/auth";
import { requireAvlPilotHttpClient } from "@/server/client-policy";
import { emptyResponse, parseJson, requestIp, route } from "@/server/http";
import { disconnectNetwork, networkDisconnectSchema } from "@/server/network";

export const runtime = "nodejs";
export async function POST(request: Request) {
  return route(request, async () => {
    const auth = await authenticateRequest(request, ["avlpilot"]);
    await requireAvlPilotHttpClient(
      request,
      undefined,
      auth.session.clientProduct === "AVLXPILOT" ? "AVLXPILOT" : "AVLPILOT",
    );
    const input = await parseJson(request, networkDisconnectSchema);
    await disconnectNetwork(
      auth,
      input.networkSessionId,
      input.reason,
      requestIp(request),
    );
    return emptyResponse();
  });
}
