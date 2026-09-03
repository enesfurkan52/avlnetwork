import { connection } from "next/server";

import { AdminCollection } from "@/features/admin";
import { listAdminReleases } from "@/server/admin";
import { serializeAdminRecords } from "@/server/admin-page";
export default async function Page() {
  await connection();
  return (
    <AdminCollection
      description="Manage stable AVLpilot release metadata and official installer publication."
      records={serializeAdminRecords(await listAdminReleases())}
      resource="releases"
      title="Client releases"
    />
  );
}
