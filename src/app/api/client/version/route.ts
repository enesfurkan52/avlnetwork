import { readPublicClientVersion } from "@/server/client-policy";
import { noStoreJson, requestIp, route } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    await enforceRateLimit(
      "client-version:ip",
      requestIp(request),
      300,
      15 * 60 * 1000,
      {
        event: "CLIENT_VERSION_RATE_LIMITED",
        title: "Too many version checks",
        detail: "Wait before checking the AVLpilot version again.",
      },
    );
    return noStoreJson(await readPublicClientVersion());
  });
}
