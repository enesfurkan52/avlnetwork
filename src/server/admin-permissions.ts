import { UserRole } from "@/generated/prisma/client";

export type AdminPermission =
  | "admin.access"
  | "users.read"
  | "users.manage"
  | "users.security"
  | "roles.manage"
  | "content.manage"
  | "releases.manage"
  | "support.manage"
  | "metrics.read"
  | "audit.read"
  | "deployments.read"
  | "exports.create"
  | "reviews.read"
  | "reviews.recommend"
  | "reviews.approve";

const rolePermissions: Readonly<Record<UserRole, readonly AdminPermission[]>> =
  {
    [UserRole.PILOT]: [],
    // Existing production administrators retain full access until explicitly
    // migrated through the role-management screen.
    [UserRole.STAFF_ADMIN]: [
      "admin.access",
      "users.read",
      "users.manage",
      "users.security",
      "roles.manage",
      "content.manage",
      "releases.manage",
      "support.manage",
      "metrics.read",
      "audit.read",
      "deployments.read",
      "exports.create",
      "reviews.read",
      "reviews.recommend",
    ],
    [UserRole.SUPER_ADMIN]: [
      "admin.access",
      "users.read",
      "users.manage",
      "users.security",
      "roles.manage",
      "content.manage",
      "releases.manage",
      "support.manage",
      "metrics.read",
      "audit.read",
      "deployments.read",
      "exports.create",
      "reviews.read",
      "reviews.recommend",
      "reviews.approve",
    ],
    [UserRole.USER_ADMIN]: [
      "admin.access",
      "users.read",
      "users.manage",
      "users.security",
      "metrics.read",
      "audit.read",
      "deployments.read",
      "exports.create",
      "reviews.read",
      "reviews.recommend",
      "reviews.approve",
    ],
    [UserRole.CONTENT_EDITOR]: ["admin.access", "content.manage"],
    [UserRole.SUPPORT_AGENT]: [
      "admin.access",
      "users.read",
      "support.manage",
      "metrics.read",
      "reviews.read",
      "reviews.recommend",
    ],
  };

export function hasAdminPermission(
  role: UserRole,
  permission: AdminPermission,
) {
  return rolePermissions[role].includes(permission);
}

export function isAdministrator(role: UserRole) {
  return hasAdminPermission(role, "admin.access");
}
