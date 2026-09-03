import { connection } from "next/server";

import { AdminTwoFactorSettings } from "@/features/admin/admin-two-factor";
import { getAdminTotpStatus } from "@/server/admin-two-factor";
import { requireAdminPage, serializeAdminRecords } from "@/server/admin-page";

export default async function Page() {
  await connection();
  const auth = await requireAdminPage();
  return (
    <AdminTwoFactorSettings
      initialStatus={serializeAdminRecords(
        await getAdminTotpStatus(auth.user.id),
      )}
    />
  );
}
