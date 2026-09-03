import { adminFaqSchema, createAdminFaq, listAdminFaqs } from "@/server/admin";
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
    return noStoreJson(await listAdminFaqs());
  });
}
export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request, "content.manage");
    return noStoreJson(
      await createAdminFaq(auth, await parseJson(request, adminFaqSchema)),
      { status: 201 },
    );
  });
}
