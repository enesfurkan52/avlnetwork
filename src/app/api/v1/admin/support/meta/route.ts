import {
  createSupportMacro,
  createSupportTag,
  getSupportAdminMetadata,
  ticketMacroSchema,
  ticketTagSchema,
} from "@/server/admin-support";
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
    await requireAdmin(request, "support.manage");
    return noStoreJson(await getSupportAdminMetadata());
  });
}

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request, "support.manage");
    const kind = new URL(request.url).searchParams.get("kind");
    if (kind === "tag")
      return noStoreJson(
        await createSupportTag(auth, await parseJson(request, ticketTagSchema)),
        { status: 201 },
      );
    if (kind === "macro")
      return noStoreJson(
        await createSupportMacro(
          auth,
          await parseJson(request, ticketMacroSchema),
        ),
        { status: 201 },
      );
    return noStoreJson(
      {
        type: "https://avlnetwork.com/problems/validation",
        title: "Invalid metadata type",
        status: 422,
        detail: "Use kind=tag or kind=macro.",
      },
      { status: 422 },
    );
  });
}
