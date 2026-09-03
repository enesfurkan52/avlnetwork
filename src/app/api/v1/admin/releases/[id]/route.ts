import {
  adminReleaseUpdateSchema,
  publicationActionSchema,
  transitionAdminRelease,
  updateAdminRelease,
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
    const auth = await requireAdminMutation(request, "releases.manage");
    const id = (await context.params).id;
    const body = await request
      .clone()
      .json()
      .catch(() => null);
    if (body && typeof body === "object" && "action" in body)
      return noStoreJson(
        await transitionAdminRelease(
          auth,
          id,
          (await parseJson(request, publicationActionSchema)).action,
        ),
      );
    return noStoreJson(
      await updateAdminRelease(
        auth,
        id,
        await parseJson(request, adminReleaseUpdateSchema),
      ),
    );
  });
}
