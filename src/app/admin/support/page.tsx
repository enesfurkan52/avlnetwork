import { connection } from "next/server";

import { AdminSupport } from "@/features/admin/admin-support";
import { listAdminSupportTickets } from "@/server/admin";
import { getSupportAdminMetadata } from "@/server/admin-support";
import { requireAdminPage } from "@/server/admin-page";
import { serializeAdminRecords } from "@/server/admin-page";
export default async function Page() {
  await connection();
  await requireAdminPage("support.manage");
  const [ticketPage, metadata] = await Promise.all([
    listAdminSupportTickets(),
    getSupportAdminMetadata(),
  ]);
  return (
    <AdminSupport
      generatedAtMs={ticketPage.generatedAtMs}
      key={`${ticketPage.items.map(({ id }) => id).join(":")}:${ticketPage.nextCursor ?? "end"}`}
      metadata={serializeAdminRecords(metadata)}
      nextCursor={ticketPage.nextCursor}
      tickets={serializeAdminRecords(ticketPage.items)}
    />
  );
}
