import { createIssueTicket, reportIssueSchema } from "@/server/support";
import {
  noStoreJson,
  parseJson,
  requestIp,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";
export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const input = await parseJson(request, reportIssueSchema);
    return noStoreJson(
      await createIssueTicket(request, requestIp(request), input),
      { status: 201 },
    );
  });
}
