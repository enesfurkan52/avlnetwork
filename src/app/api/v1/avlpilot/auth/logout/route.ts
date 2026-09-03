import { desktopRefreshSchema, revokeRefreshSession } from "@/server/auth";
import { requireAvlPilotHttpClient } from "@/server/client-policy";
import { emptyResponse, parseJson, requestIp, route } from "@/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    const { refreshToken, clientVersion, clientProduct } = await parseJson(
      request,
      desktopRefreshSchema,
    );
    await requireAvlPilotHttpClient(request, clientVersion, clientProduct);
    await revokeRefreshSession(
      refreshToken,
      "AVLPILOT",
      requestIp(request),
      request,
    );
    return emptyResponse();
  });
}
