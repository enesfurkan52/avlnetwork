// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { adminBanSchema } from "./admin-users";

describe("admin user restriction validation", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-29T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("accepts permanent and bounded temporary restrictions", () => {
    expect(
      adminBanSchema.safeParse({
        scope: "network",
        reason: "Repeated network abuse confirmed by audit evidence.",
        expiresAt: null,
      }).success,
    ).toBe(true);
    expect(
      adminBanSchema.safeParse({
        scope: "account",
        reason: "Temporary account protection during investigation.",
        expiresAt: "2026-07-29T18:00:00.000Z",
      }).success,
    ).toBe(true);
  });

  it("rejects expired, trivial and excessive temporary restrictions", () => {
    expect(
      adminBanSchema.safeParse({
        scope: "network",
        reason: "Audit evidence requires a temporary restriction.",
        expiresAt: "2026-07-29T11:59:00.000Z",
      }).success,
    ).toBe(false);
    expect(
      adminBanSchema.safeParse({
        scope: "network",
        reason: "Audit evidence requires a temporary restriction.",
        expiresAt: "2026-07-29T12:02:00.000Z",
      }).success,
    ).toBe(false);
    expect(
      adminBanSchema.safeParse({
        scope: "account",
        reason: "Use the permanent option for this policy decision.",
        expiresAt: "2027-08-01T12:00:00.000Z",
      }).success,
    ).toBe(false);
  });
});
