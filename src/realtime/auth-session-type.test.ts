import { describe, expect, it } from "vitest";

import { SessionClientType } from "@/generated/prisma/client";

import { sessionClientTypeForRealtimeRole } from "./auth-session-type";

describe("sessionClientTypeForRealtimeRole", () => {
  it.each(["network", "control"] as const)(
    "keeps the %s realtime socket on the AVLpilot auth session",
    (role) => {
      expect(sessionClientTypeForRealtimeRole(role)).toBe(
        SessionClientType.AVLPILOT,
      );
    },
  );

  it("keeps radar on the web auth session", () => {
    expect(sessionClientTypeForRealtimeRole("radar")).toBe(
      SessionClientType.WEB,
    );
  });
});
