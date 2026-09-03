// @vitest-environment node

import { describe, expect, it } from "vitest";

import { UserRole } from "@/generated/prisma/client";

import { adminOverviewVisibilityForRole } from "./admin-overview-visibility";

describe("admin overview visibility", () => {
  it("grants Super Admins every operational dataset", () => {
    expect(adminOverviewVisibilityForRole(UserRole.SUPER_ADMIN)).toEqual({
      users: true,
      support: true,
      audit: true,
      deployments: true,
    });
  });

  it("limits support agents to users and support operations", () => {
    expect(adminOverviewVisibilityForRole(UserRole.SUPPORT_AGENT)).toEqual({
      users: true,
      support: true,
      audit: false,
      deployments: false,
    });
  });

  it("does not leak metrics to content-only administrators", () => {
    expect(adminOverviewVisibilityForRole(UserRole.CONTENT_EDITOR)).toEqual({
      users: false,
      support: false,
      audit: false,
      deployments: false,
    });
  });
});
