import { describe, expect, it } from "vitest";

import {
  changePasswordSchema,
  notificationSettingsSchema,
  privacySettingsSchema,
  profileSettingsSchema,
} from "./schemas";

describe("settings validation", () => {
  it("accepts and trims complete profile settings", () => {
    const result = profileSettingsSchema.parse({
      bio: "  Structured long-haul operations.  ",
      countryCode: "TR",
      displayName: "  Alex Morgan  ",
      preferredSimulator: "msfs2024",
    });

    expect(result.displayName).toBe("Alex Morgan");
    expect(result.bio).toBe("Structured long-haul operations.");
  });

  it.each(["xPlane11", "xPlane12"])(
    "accepts %s as a preferred simulator",
    (preferredSimulator) => {
      expect(
        profileSettingsSchema.safeParse({
          bio: "X-Plane operations",
          countryCode: "TR",
          displayName: "Alex Morgan",
          preferredSimulator,
        }).success,
      ).toBe(true);
    },
  );

  it("requires a strong, confirmed, and changed password", () => {
    expect(
      changePasswordSchema.safeParse({
        confirmPassword: "Weak",
        currentPassword: "Flightdeck2026!",
        newPassword: "Weak",
      }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        confirmPassword: "NewFlightdeck2027!",
        currentPassword: "Flightdeck2026!",
        newPassword: "NewFlightdeck2027!",
      }).success,
    ).toBe(true);
  });

  it("validates every notification and privacy preference", () => {
    expect(
      notificationSettingsSchema.safeParse({
        clientUpdates: true,
        communityDigest: false,
        networkAnnouncements: true,
        operationsNotices: true,
      }).success,
    ).toBe(true);
    expect(
      privacySettingsSchema.safeParse({
        profileDiscoverable: true,
        showFlightHistory: false,
        showFlightStatistics: true,
      }).success,
    ).toBe(true);
  });
});
