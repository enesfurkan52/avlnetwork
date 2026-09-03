import { connection } from "next/server";

import { AdminUsers } from "@/features/admin/admin-users";
import {
  getAdminUserManagementSummary,
  listAdminUsersPage,
} from "@/server/admin-users";
import { requireAdminPage, serializeAdminRecords } from "@/server/admin-page";
import { hasAdminPermission } from "@/server/admin-permissions";

export default async function Page() {
  await connection();
  const auth = await requireAdminPage("users.read");
  const [initialPage, summary] = await Promise.all([
    listAdminUsersPage({ pageSize: 25 }),
    getAdminUserManagementSummary(),
  ]);
  return (
    <AdminUsers
      capabilities={{
        export: hasAdminPermission(auth.user.role, "exports.create"),
        manageRole: hasAdminPermission(auth.user.role, "roles.manage"),
        manageUser: hasAdminPermission(auth.user.role, "users.manage"),
        securityProfile: hasAdminPermission(auth.user.role, "users.security"),
      }}
      initialPage={serializeAdminRecords(initialPage)}
      summary={serializeAdminRecords(summary)}
    />
  );
}
