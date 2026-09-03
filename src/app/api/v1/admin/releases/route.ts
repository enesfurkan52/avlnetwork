import {
  adminReleaseSchema,
  createAdminRelease,
  listAdminReleases,
} from "@/server/admin";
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
    await requireAdmin(request, "releases.manage");
    return noStoreJson(await listAdminReleases());
  });
}
export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request, "releases.manage");
    return noStoreJson(
      await createAdminRelease(
        auth,
        await parseJson(request, adminReleaseSchema),
      ),
      { status: 201 },
    );
  });
}
