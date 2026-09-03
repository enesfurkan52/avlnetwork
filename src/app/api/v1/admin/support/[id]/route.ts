import {
  supportTicketAdminUpdateSchema,
  updateAdminSupportTicket,
} from "@/server/admin";
import { requireAdminMutation } from "@/server/auth";
import {
  noStoreJson,
  parseJson,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request, "support.manage");
    return noStoreJson(
      await updateAdminSupportTicket(
        auth,
        (await context.params).id,
        await parseJson(request, supportTicketAdminUpdateSchema),
      ),
    );
  });
}
