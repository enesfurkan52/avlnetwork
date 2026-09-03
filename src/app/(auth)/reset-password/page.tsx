import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/layout";
import { ResetPasswordForm } from "@/features/auth";
import { publicEnvironment } from "@/lib/env";

export const metadata: Metadata = { title: "Set a new password" };

export default function ResetPasswordPage() {
  if (!publicEnvironment.emailFlowsEnabled) redirect("/sign-in");
  return (
    <AuthShell
      title="Set a new password"
      description="Choose a strong replacement for your AVL Network credential."
      asideTitle="Secure the next session."
      asideDescription="Completing recovery revokes every existing session for this account."
    >
      <ResetPasswordForm />
    </AuthShell>
  );
}
