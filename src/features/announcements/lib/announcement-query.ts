import {
  AnnouncementCategory,
  type AnnouncementCategory as AnnouncementCategoryValue,
  type AnnouncementQuery,
} from "@/contracts";

export const ANNOUNCEMENTS_PAGE_SIZE = 4;
export const ANNOUNCEMENT_SEARCH_LIMIT = 80;

const announcementCategories = new Set<AnnouncementCategoryValue>(
  Object.values(AnnouncementCategory),
);

export interface AnnouncementUrlState {
  readonly category: AnnouncementCategoryValue | null;
  readonly page: number;
  readonly search: string;
}

interface SearchParamsReader {
  get(name: string): string | null;
}

export function isAnnouncementCategory(
  value: string | null,
): value is AnnouncementCategoryValue {
  return (
    value !== null &&
    announcementCategories.has(value as AnnouncementCategoryValue)
  );
}

export function readAnnouncementUrlState(
  searchParams: SearchParamsReader,
): AnnouncementUrlState {
  const rawPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const category = searchParams.get("category");

  return {
    category: isAnnouncementCategory(category) ? category : null,
    page: Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1,
    search: (searchParams.get("q") ?? "")
      .trim()
      .slice(0, ANNOUNCEMENT_SEARCH_LIMIT),
  };
}

export function toAnnouncementQuery(
  state: AnnouncementUrlState,
): AnnouncementQuery {
  return {
    page: state.page,
    pageSize: ANNOUNCEMENTS_PAGE_SIZE,
    ...(state.search ? { search: state.search } : {}),
    ...(state.category ? { category: state.category } : {}),
  };
}

export interface AnnouncementUrlUpdate {
  readonly category?: AnnouncementCategoryValue | null;
  readonly page?: number;
  readonly search?: string | null;
}

export function buildAnnouncementUrl(
  pathname: string,
  currentSearchParams: string,
  update: AnnouncementUrlUpdate,
): string {
  const next = new URLSearchParams(currentSearchParams);

  if ("search" in update) {
    const search = update.search?.trim().slice(0, ANNOUNCEMENT_SEARCH_LIMIT);
    if (search) {
      next.set("q", search);
    } else {
      next.delete("q");
    }
  }

  if ("category" in update) {
    if (update.category) {
      next.set("category", update.category);
    } else {
      next.delete("category");
    }
  }

  if ("page" in update) {
    if (update.page && update.page > 1) {
      next.set("page", String(Math.trunc(update.page)));
    } else {
      next.delete("page");
    }
  }

  const query = next.toString();
  return query ? `${pathname}?${query}` : pathname;
}
