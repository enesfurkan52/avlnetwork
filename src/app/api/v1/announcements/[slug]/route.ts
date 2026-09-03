import { getPublishedAnnouncement } from "@/server/content";
import { publicJson, route } from "@/server/http";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  return route(request, async () =>
    publicJson(await getPublishedAnnouncement((await context.params).slug)),
  );
}
