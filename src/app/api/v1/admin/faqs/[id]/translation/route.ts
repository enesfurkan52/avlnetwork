import {
  translateFaq,
  translationActionSchema,
} from "@/server/admin-translations";
import { requireAdminMutation } from "@/server/auth";
import {
  noStoreJson,
  parseJson,
  requireSameOrigin,
  route,
} from "@/server/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request, "content.manage");
    const { id } = await context.params;
    const input = await parseJson(request, translationActionSchema);
    return noStoreJson(await translateFaq(auth, id, input));
  });
}
