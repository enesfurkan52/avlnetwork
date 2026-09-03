import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/layout";
import { ForgotPasswordForm } from "@/features/auth";
import { publicEnvironment } from "@/lib/env";

export const metadata: Metadata = {
  title: "Account recovery",
  description:
    "Prepare the password recovery process for your AVL Network pilot account.",
};

export default function ForgotPasswordPage() {
  if (!publicEnvironment.emailFlowsEnabled) redirect("/sign-in");
  return (
    <AuthShell
      asideDescription="Account recovery is designed to protect your pilot identity while keeping the next step clear."
      asideTitle="A controlled route back to your account."
      description="Enter your account email and we’ll prepare a secure, single-use recovery link."
      eyebrow="Account recovery"
      title="Reset your password"
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
