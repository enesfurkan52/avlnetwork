import { mergeSupportTicket, ticketMergeSchema } from "@/server/admin-support";
import { requireAdminMutation } from "@/server/auth";
import {
  noStoreJson,
  parseJson,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request, "support.manage");
    return noStoreJson(
      await mergeSupportTicket(
        auth,
        (await context.params).id,
        await parseJson(request, ticketMergeSchema),
      ),
    );
  });
}
