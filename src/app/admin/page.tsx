import { connection } from "next/server";

import { AdminOperationsDashboard } from "@/features/admin/admin-operations-dashboard";
import { requireAdminPage, serializeAdminRecords } from "@/server/admin-page";
import { getAdminOverview } from "@/server/admin-overview";
import { adminOverviewVisibilityForRole } from "@/server/admin-overview-visibility";
import { formatPilotId } from "@/server/security";

export default async function AdminOverviewPage() {
  await connection();
  const auth = await requireAdminPage("metrics.read");
  const overview = await getAdminOverview(
    "24h",
    adminOverviewVisibilityForRole(auth.user.role),
  );

  return (
    <AdminOperationsDashboard
      initialOverview={serializeAdminRecords(overview)}
      operator={{
        displayName: auth.user.profile!.displayName,
        pilotId: formatPilotId(auth.user.profile!.pilotNumber),
      }}
    />
  );
}
