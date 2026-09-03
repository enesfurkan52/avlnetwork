import { connection } from "next/server";

import { AdminRetentionHolds } from "@/features/admin/admin-retention-holds";
import { requireAdminPage } from "@/server/admin-page";
import { serializeAdminRecords } from "@/server/admin-page";
import { listRetentionHolds } from "@/server/retention-holds";

export default async function Page() {
  await connection();
  await requireAdminPage("audit.read");
  return (
    <AdminRetentionHolds
      holds={serializeAdminRecords(await listRetentionHolds())}
    />
  );
}
