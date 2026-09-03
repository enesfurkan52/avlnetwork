import { AnnouncementCategory } from "@/contracts";
import { describe, expect, it } from "vitest";

import {
  ANNOUNCEMENTS_PAGE_SIZE,
  buildAnnouncementUrl,
  readAnnouncementUrlState,
  toAnnouncementQuery,
} from "./announcement-query";

describe("announcement URL state", () => {
  it("normalizes valid filters into a typed service query", () => {
    const params = new URLSearchParams(
      "q=%20preview%20&category=client&page=2",
    );
    const state = readAnnouncementUrlState(params);

    expect(state).toEqual({
      category: AnnouncementCategory.Client,
      page: 2,
      search: "preview",
    });
    expect(toAnnouncementQuery(state)).toEqual({
      category: AnnouncementCategory.Client,
      page: 2,
      pageSize: ANNOUNCEMENTS_PAGE_SIZE,
      search: "preview",
    });
  });

  it("falls back safely for unsupported categories and invalid pages", () => {
    expect(
      readAnnouncementUrlState(new URLSearchParams("category=staff&page=-8")),
    ).toEqual({
      category: null,
      page: 1,
      search: "",
    });
  });

  it("updates one filter while preserving the rest and resets page one", () => {
    expect(
      buildAnnouncementUrl("/announcements", "category=operations&page=3", {
        page: 1,
        search: "routes",
      }),
    ).toBe("/announcements?category=operations&q=routes");
  });

  it("returns the clean route after all filters are cleared", () => {
    expect(
      buildAnnouncementUrl(
        "/announcements",
        "q=client&category=client&page=2",
        { category: null, page: 1, search: null },
      ),
    ).toBe("/announcements");
  });
});
