import { beginAdminPasskeyRegistration } from "@/server/admin-passkeys";
import { requireAdminMutation } from "@/server/auth";
import { noStoreJson, requireSameOrigin, route } from "@/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request, "reviews.approve");
    return noStoreJson(await beginAdminPasskeyRegistration(auth));
  });
}
