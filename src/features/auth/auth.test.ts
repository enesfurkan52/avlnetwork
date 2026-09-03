import { describe, expect, it } from "vitest";

import { Simulator } from "@/contracts";

import {
  getPasswordStrength,
  pilotIdReminderSchema,
  registerSchema,
  signInSchema,
} from "./schemas";
import { resolveSafeReturnTo } from "./utils";

describe("authentication schemas", () => {
  it("accepts a complete registration contract", () => {
    const result = registerSchema.safeParse({
      realName: "Alex Morgan",
      displayName: "Alex M.",
      email: "alex@example.com",
      password: "Flightdeck2026!",
      confirmPassword: "Flightdeck2026!",
      countryCode: "TR",
      preferredSimulator: Simulator.Msfs2024,
      acceptRules: true,
    });

    expect(result.success).toBe(true);
  });

  it.each([Simulator.XPlane11, Simulator.XPlane12])(
    "accepts %s as a registration simulator",
    (preferredSimulator) => {
      const result = registerSchema.safeParse({
        realName: "Alex Morgan",
        displayName: "Alex M.",
        email: "alex@example.com",
        password: "Flightdeck2026!",
        confirmPassword: "Flightdeck2026!",
        countryCode: "TR",
        preferredSimulator,
        acceptRules: true,
      });

      expect(result.success).toBe(true);
    },
  );

  it("rejects mismatched registration passwords", () => {
    const result = registerSchema.safeParse({
      realName: "Alex Morgan",
      displayName: "Alex M.",
      email: "alex@example.com",
      password: "Flightdeck2026!",
      confirmPassword: "Anotherdeck2026!",
      countryCode: "TR",
      preferredSimulator: Simulator.Msfs2024,
      acceptRules: true,
    });

    expect(result.success).toBe(false);
    expect(
      result.error?.issues.some((issue) => issue.path[0] === "confirmPassword"),
    ).toBe(true);
  });

  it("requires valid pilot credentials", () => {
    expect(
      signInSchema.safeParse({
        email: "not-an-email",
        password: "",
        rememberMe: false,
      }).success,
    ).toBe(false);
  });

  it("requires both an email and password for Pilot ID reminders", () => {
    expect(
      pilotIdReminderSchema.safeParse({
        email: "pilot@example.com",
        password: "Flightdeck2026!",
      }).success,
    ).toBe(true);
    expect(
      pilotIdReminderSchema.safeParse({
        email: "not-an-email",
        password: "",
      }).success,
    ).toBe(false);
  });
});

describe("password strength", () => {
  it("reports each strong-password requirement", () => {
    const strength = getPasswordStrength("Flightdeck2026!");

    expect(strength.score).toBe(5);
    expect(Object.values(strength.checks).every(Boolean)).toBe(true);
    expect(strength.label).toBe("Excellent");
  });
});

describe("safe authentication return paths", () => {
  it("preserves protected destinations and their query strings", () => {
    expect(resolveSafeReturnTo("/flight-history?status=filed")).toBe(
      "/flight-history?status=filed",
    );
  });

  it("preserves the protected radar destination", () => {
    expect(resolveSafeReturnTo("/radar?aircraft=AVL123&follow=true")).toBe(
      "/radar?aircraft=AVL123&follow=true",
    );
  });

  it.each([
    "https://example.com",
    "//example.com/dashboard",
    "/rules",
    "/dashboard\\example.com",
    "/dashboard/../../rules",
  ])("rejects unsafe or public return path %s", (candidate) => {
    expect(resolveSafeReturnTo(candidate)).toBe("/dashboard");
  });
});
