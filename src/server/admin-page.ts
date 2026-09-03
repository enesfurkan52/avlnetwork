import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { requireAdmin } from "./auth";
import type { AdminPermission } from "./admin-permissions";
import { getServerEnvironment } from "./env";

export async function requireAdminPage(
  permission: AdminPermission = "admin.access",
) {
  const cookieStore = await cookies();
  try {
    return await requireAdmin(
      new Request(`${getServerEnvironment().appUrl}/admin`, {
        headers: { cookie: cookieStore.toString() },
      }),
      permission,
    );
  } catch {
    redirect("/dashboard?admin=forbidden");
  }
}

export function serializeAdminRecords<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
