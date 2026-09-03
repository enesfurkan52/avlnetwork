import { AdminDocumentation } from "@/features/admin/admin-documentation";
import { requireAdminPage, serializeAdminRecords } from "@/server/admin-page";
import { listAdminPages } from "@/server/admin-pages";

export default async function AdminDocumentationPage() {
  await requireAdminPage("content.manage");
  return (
    <AdminDocumentation pages={serializeAdminRecords(await listAdminPages())} />
  );
}
