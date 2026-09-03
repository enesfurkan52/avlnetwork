// @vitest-environment node

import { describe, expect, it } from "vitest";

import { UserRole } from "@/generated/prisma/client";

import { hasAdminPermission } from "./admin-permissions";

describe("account review permissions", () => {
  it("lets support agents investigate but never approve", () => {
    expect(hasAdminPermission(UserRole.SUPPORT_AGENT, "reviews.read")).toBe(
      true,
    );
    expect(
      hasAdminPermission(UserRole.SUPPORT_AGENT, "reviews.recommend"),
    ).toBe(true);
    expect(hasAdminPermission(UserRole.SUPPORT_AGENT, "reviews.approve")).toBe(
      false,
    );
  });

  it("limits final approval to explicit user and super admins", () => {
    expect(hasAdminPermission(UserRole.USER_ADMIN, "reviews.approve")).toBe(
      true,
    );
    expect(hasAdminPermission(UserRole.SUPER_ADMIN, "reviews.approve")).toBe(
      true,
    );
    expect(hasAdminPermission(UserRole.STAFF_ADMIN, "reviews.approve")).toBe(
      false,
    );
  });

  it("keeps operational visibility least-privileged", () => {
    expect(hasAdminPermission(UserRole.SUPER_ADMIN, "audit.read")).toBe(true);
    expect(hasAdminPermission(UserRole.USER_ADMIN, "users.security")).toBe(
      true,
    );
    expect(hasAdminPermission(UserRole.SUPPORT_AGENT, "support.manage")).toBe(
      true,
    );
    expect(hasAdminPermission(UserRole.SUPPORT_AGENT, "exports.create")).toBe(
      false,
    );
    expect(hasAdminPermission(UserRole.CONTENT_EDITOR, "metrics.read")).toBe(
      false,
    );
  });
});
