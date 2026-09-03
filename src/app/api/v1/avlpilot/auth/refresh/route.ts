import {
  desktopRefreshSchema,
  refreshUserSession,
  tokenPairResult,
} from "@/server/auth";
import { requireAvlPilotRefreshClient } from "@/server/client-policy";
import { noStoreJson, parseJson, requestIp, route } from "@/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    const input = await parseJson(request, desktopRefreshSchema);
    await requireAvlPilotRefreshClient(
      request,
      input.clientVersion,
      input.clientProduct,
    );
    return noStoreJson(
      tokenPairResult(
        await refreshUserSession(
          input.refreshToken,
          "AVLPILOT",
          requestIp(request),
          input.clientVersion && input.instanceId
            ? {
                clientVersion: input.clientVersion,
                instanceId: input.instanceId,
                clientProduct: input.clientProduct,
              }
            : undefined,
          request,
        ),
      ),
    );
  });
}
