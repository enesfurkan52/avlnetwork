import type { AnnouncementQuery, FlightHistoryQuery } from "@/contracts";

export const queryKeys = {
  auth: {
    all: ["auth"] as const,
    session: ["auth", "session"] as const,
  },
  users: {
    all: ["users"] as const,
    current: ["users", "current"] as const,
    achievements: ["users", "achievements"] as const,
    publicProfile: (pilotId: string) =>
      ["users", "publicProfile", pilotId] as const,
  },
  flightPlans: {
    all: ["flightPlans"] as const,
    draft: ["flightPlans", "draft"] as const,
    active: ["flightPlans", "active"] as const,
    detail: (id: string) => ["flightPlans", "detail", id] as const,
  },
  flights: {
    all: ["flights"] as const,
    histories: ["flights", "history"] as const,
    history: (query: FlightHistoryQuery) =>
      ["flights", "history", query] as const,
    detail: (id: string) => ["flights", "detail", id] as const,
    summary: ["flights", "summary"] as const,
    recent: (limit = 5) => ["flights", "recent", limit] as const,
  },
  announcements: {
    all: ["announcements"] as const,
    lists: ["announcements", "list"] as const,
    list: (query: AnnouncementQuery) =>
      ["announcements", "list", query] as const,
    detail: (slug: string) => ["announcements", "detail", slug] as const,
    latest: (limit = 3) => ["announcements", "latest", limit] as const,
  },
  statistics: {
    all: ["statistics"] as const,
    network: ["statistics", "network"] as const,
    pilot: ["statistics", "pilot"] as const,
  },
  downloads: {
    all: ["downloads"] as const,
    currentRelease: ["downloads", "currentRelease"] as const,
  },
  support: {
    all: ["support"] as const,
    faqs: (search = "") => ["support", "faqs", search] as const,
    tickets: ["support", "tickets"] as const,
  },
  settings: {
    all: ["settings"] as const,
    current: ["settings", "current"] as const,
  },
} as const;
