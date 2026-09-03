import { AnnouncementCategory } from "@/contracts";
import { getPublishedAnnouncements } from "@/server/content";
import { publicJson, route } from "@/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    const url = new URL(request.url);
    const categoryValue = url.searchParams.get("category") ?? undefined;
    const category = Object.values(AnnouncementCategory).find(
      (value) => value === categoryValue,
    );
    const search = url.searchParams.get("search")?.trim();
    return publicJson(
      await getPublishedAnnouncements({
        page: Number(url.searchParams.get("page") ?? 1),
        pageSize: Number(url.searchParams.get("pageSize") ?? 12),
        ...(search ? { search } : {}),
        ...(category ? { category } : {}),
      }),
    );
  });
}
