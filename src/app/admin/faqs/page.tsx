import { connection } from "next/server";

import { AdminCollection } from "@/features/admin";
import { listAdminFaqs } from "@/server/admin";
import { serializeAdminRecords } from "@/server/admin-page";
export default async function Page() {
  await connection();
  return (
    <AdminCollection
      description="Maintain searchable, structured support guidance."
      records={serializeAdminRecords(await listAdminFaqs())}
      resource="faqs"
      title="FAQ articles"
    />
  );
}
