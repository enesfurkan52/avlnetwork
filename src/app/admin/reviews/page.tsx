import { connection } from "next/server";

import { AccountReviews } from "@/features/admin/account-reviews";
import {
  listDuplicateReviewCases,
  listPendingBreakGlassActivations,
} from "@/server/account-reviews";
import { hasAdminPermission } from "@/server/admin-permissions";
import { requireAdminPage, serializeAdminRecords } from "@/server/admin-page";

export default async function Page() {
  await connection();
  const auth = await requireAdminPage("reviews.read");
  const pendingBreakGlass = hasAdminPermission(
    auth.user.role,
    "reviews.approve",
  )
    ? await listPendingBreakGlassActivations()
    : [];
  return (
    <AccountReviews
      initialCases={serializeAdminRecords(await listDuplicateReviewCases())}
      pendingBreakGlass={serializeAdminRecords(pendingBreakGlass)}
    />
  );
}
