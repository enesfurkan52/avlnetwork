import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/layout";
import { VerifyEmailForm } from "@/features/auth";
import { publicEnvironment } from "@/lib/env";

export const metadata: Metadata = { title: "Verify email" };

export default function VerifyEmailPage() {
  if (!publicEnvironment.emailFlowsEnabled) redirect("/sign-in");
  return (
    <AuthShell
      title="Verify your email"
      description="Confirm the address attached to your permanent Pilot ID."
      asideTitle="Activate your pilot identity."
      asideDescription="Verification protects every AVL Network account before its first session."
    >
      <VerifyEmailForm />
    </AuthShell>
  );
}
