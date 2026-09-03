import {
  adminPageActionSchema,
  adminPageUpdateSchema,
  transitionAdminPage,
  updateAdminPage,
} from "@/server/admin-pages";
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
    return noStoreJson(
      body && typeof body === "object" && "action" in body
        ? await transitionAdminPage(
            auth,
            id,
            await parseJson(request, adminPageActionSchema),
          )
        : await updateAdminPage(
            auth,
            id,
            await parseJson(request, adminPageUpdateSchema),
          ),
    );
  });
}
