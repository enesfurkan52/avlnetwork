import {
  createAdminPage,
  adminPageSchema,
  listAdminPages,
} from "@/server/admin-pages";
import { requireAdmin, requireAdminMutation } from "@/server/auth";
import {
  noStoreJson,
  parseJson,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    await requireAdmin(request, "content.manage");
    return noStoreJson(await listAdminPages());
  });
}

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request, "content.manage");
    return noStoreJson(
      await createAdminPage(auth, await parseJson(request, adminPageSchema)),
      { status: 201 },
    );
  });
}
