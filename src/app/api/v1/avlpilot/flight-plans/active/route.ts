import { authenticateRequest } from "@/server/auth";
import { getCachedActiveFlightPlan } from "@/server/active-flight-plan-cache";
import { requireAvlPilotHttpClient } from "@/server/client-policy";
import { getActivePlan } from "@/server/flight-plans";
import { route } from "@/server/http";

export const runtime = "nodejs";
export async function GET(request: Request) {
  return route(request, async () => {
    const auth = await authenticateRequest(request, ["avlpilot"]);
    await requireAvlPilotHttpClient(
      request,
      undefined,
      auth.session.clientProduct === "AVLXPILOT" ? "AVLXPILOT" : "AVLPILOT",
    );
    const snapshot = await getCachedActiveFlightPlan(auth.user.id, () =>
      getActivePlan(auth),
    );
    const headers = {
      "Cache-Control": "private, no-cache",
      ETag: snapshot.etag,
    };
    if (request.headers.get("if-none-match") === snapshot.etag)
      return new Response(null, { status: 304, headers });
    if (!snapshot.plan) return new Response(null, { status: 204, headers });
    return Response.json(snapshot.plan, { headers });
  });
}
