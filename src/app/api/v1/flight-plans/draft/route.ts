import { authenticateRequest } from "@/server/auth";
import {
  deleteDraft,
  flightPlanRequestSchema,
  getDraft,
  saveDraft,
} from "@/server/flight-plans";
import {
  emptyResponse,
  noStoreJson,
  parseJson,
  requestIp,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    const draft = await getDraft(await authenticateRequest(request, ["web"]));
    return draft ? noStoreJson(draft) : emptyResponse();
  });
}

export async function PUT(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await authenticateRequest(request, ["web"]);
    return noStoreJson(
      await saveDraft(
        auth,
        await parseJson(request, flightPlanRequestSchema),
        requestIp(request),
      ),
    );
  });
}

export async function DELETE(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    await deleteDraft(
      await authenticateRequest(request, ["web"]),
      requestIp(request),
    );
    return emptyResponse();
  });
}
