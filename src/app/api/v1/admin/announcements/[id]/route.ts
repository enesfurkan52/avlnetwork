import {
  adminAnnouncementUpdateSchema,
  contentPublicationActionSchema,
  transitionAdminAnnouncement,
  updateAdminAnnouncement,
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
    const auth = await requireAdminMutation(request, "content.manage");
    const id = (await context.params).id;
    const body = await request
      .clone()
      .json()
      .catch(() => null);
    if (body && typeof body === "object" && "action" in body) {
      const input = await parseJson(request, contentPublicationActionSchema);
      return noStoreJson(
        await transitionAdminAnnouncement(
          auth,
          id,
          input.action,
          input.revision,
        ),
      );
    }
    return noStoreJson(
      await updateAdminAnnouncement(
        auth,
        id,
        await parseJson(request, adminAnnouncementUpdateSchema),
      ),
    );
  });
}
