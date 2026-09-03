import { authenticateRequest } from "@/server/auth";
import { requireAvlPilotHttpClient } from "@/server/client-policy";
import { noStoreJson, route } from "@/server/http";
import { createFlightPlanControlTicket } from "@/server/network";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    const auth = await authenticateRequest(request, ["avlpilot"]);
    await requireAvlPilotHttpClient(
      request,
      undefined,
      auth.session.clientProduct === "AVLXPILOT" ? "AVLXPILOT" : "AVLPILOT",
    );
    return noStoreJson(await createFlightPlanControlTicket(auth));
  });
}
