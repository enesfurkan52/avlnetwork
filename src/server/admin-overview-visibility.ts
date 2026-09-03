import type { UserRole } from "@/generated/prisma/client";

import { hasAdminPermission } from "./admin-permissions";
import type { AdminOverviewVisibility } from "./admin-overview";

export function adminOverviewVisibilityForRole(
  role: UserRole,
): AdminOverviewVisibility {
  return {
    users: hasAdminPermission(role, "users.read"),
    support: hasAdminPermission(role, "support.manage"),
    audit: hasAdminPermission(role, "audit.read"),
    deployments: hasAdminPermission(role, "deployments.read"),
  };
}
