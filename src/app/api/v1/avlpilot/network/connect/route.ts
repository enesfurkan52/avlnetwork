import { authenticateRequest } from "@/server/auth";
import { requireAvlPilotHttpClient } from "@/server/client-policy";
import { noStoreJson, parseJson, requestIp, route } from "@/server/http";
import { connectNetwork, networkConnectSchema } from "@/server/network";

export const runtime = "nodejs";
export async function POST(request: Request) {
  return route(request, async () => {
    const auth = await authenticateRequest(request, ["avlpilot"]);
    const input = await parseJson(request, networkConnectSchema);
    await requireAvlPilotHttpClient(
      request,
      input.clientVersion,
      auth.session.clientProduct === "AVLXPILOT" ? "AVLXPILOT" : "AVLPILOT",
    );
    return noStoreJson(await connectNetwork(auth, input, requestIp(request)), {
      status: 201,
    });
  });
}
