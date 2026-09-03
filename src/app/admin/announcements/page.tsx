import { connection } from "next/server";

import { AdminCollection } from "@/features/admin";
import { listAdminAnnouncements } from "@/server/admin";
import { serializeAdminRecords } from "@/server/admin-page";
export default async function Page() {
  await connection();
  return (
    <AdminCollection
      description="Create, review, publish, and archive network announcements."
      records={serializeAdminRecords(await listAdminAnnouncements())}
      resource="announcements"
      title="Announcements"
    />
  );
}
