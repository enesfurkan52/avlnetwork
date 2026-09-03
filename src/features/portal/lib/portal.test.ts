import {
  AccountStatus,
  AnnouncementCategory,
  Simulator,
  type AnnouncementDto,
  type UserProfileDto,
} from "@/contracts";
import { describe, expect, it } from "vitest";

import {
  announcementsToNotifications,
  toPortalIdentity,
} from "./portal-models";
import { buildPortalReturnTo, buildPortalSignInHref } from "./portal-redirect";

const user: UserProfileDto = {
  avatarUrl: null,
  accountStatus: AccountStatus.Active,
  bio: null,
  countryCode: "TR",
  displayName: "Aylin Kaya",
  email: "aylin@example.test",
  id: "usr_test",
  joinedAtUtc: "2026-01-01T00:00:00.000Z",
  lastSeenAtUtc: "2026-07-15T00:00:00.000Z",
  pilotId: "AVL2048",
  preferredSimulator: Simulator.Msfs2024,
  publicCallsign: "AVL2048",
  realName: "Aylin Kaya",
  simBriefIdentifier: null,
  role: "pilot",
};

const announcement: AnnouncementDto = {
  author: "Network Operations",
  category: AnnouncementCategory.Network,
  content: [],
  excerpt: "A concise operational update.",
  featured: false,
  id: "ann_test",
  publishedAtUtc: "2026-07-12T16:00:00.000Z",
  readTimeMinutes: 2,
  slug: "operational-update",
  title: "Operational update",
};

describe("portal session presentation", () => {
  it("maps private profile data to the identity shown in the shell", () => {
    expect(toPortalIdentity(user)).toEqual({
      avatarUrl: null,
      displayName: "Aylin Kaya",
      email: "aylin@example.test",
      pilotId: "AVL2048",
      statusLabel: "Active pilot",
    });
  });

  it("maps network notices to linked portal notifications", () => {
    expect(announcementsToNotifications([announcement])).toEqual([
      {
        description: "A concise operational update.",
        href: "/announcements/operational-update",
        id: "ann_test",
        timestampLabel: "12 Jul 2026",
        title: "Operational update",
        unread: true,
      },
    ]);
  });
});

describe("portal redirects", () => {
  it("preserves a protected route, query, and fragment", () => {
    const returnTo = buildPortalReturnTo(
      "/flight-history",
      "?status=completed",
      "#recent",
    );

    expect(returnTo).toBe("/flight-history?status=completed#recent");
    expect(buildPortalSignInHref(returnTo)).toBe(
      "/sign-in?returnTo=%2Fflight-history%3Fstatus%3Dcompleted%23recent",
    );
  });

  it("falls back to the dashboard for public or external destinations", () => {
    expect(buildPortalReturnTo("/announcements")).toBe("/dashboard");
    expect(buildPortalSignInHref("//malicious.example/path")).toBe(
      "/sign-in?returnTo=%2Fdashboard",
    );
  });
});
