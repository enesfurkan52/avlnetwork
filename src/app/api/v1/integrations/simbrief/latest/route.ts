import { authenticateRequest } from "@/server/auth";
import {
  emptyResponse,
  noStoreJson,
  parseJson,
  requestIp,
  requireSameOrigin,
  route,
} from "@/server/http";
import {
  forgetSimBriefIdentifier,
  importLatestSimBriefPlan,
  simBriefImportRequestSchema,
} from "@/server/simbrief";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await authenticateRequest(request, ["web"]);
    const input = await parseJson(request, simBriefImportRequestSchema);
    return noStoreJson(
      await importLatestSimBriefPlan(
        auth,
        input.identifier,
        requestIp(request),
      ),
    );
  });
}

export async function DELETE(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await authenticateRequest(request, ["web"]);
    await forgetSimBriefIdentifier(auth, requestIp(request));
    return emptyResponse();
  });
}
