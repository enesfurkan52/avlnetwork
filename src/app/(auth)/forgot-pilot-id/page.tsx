import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/layout";
import { PilotIdReminderForm } from "@/features/auth";
import { publicEnvironment } from "@/lib/env";

export const metadata: Metadata = {
  title: "Find your Pilot ID",
  description:
    "Request a secure reminder of the permanent Pilot ID attached to your AVL Network account.",
};

export default function ForgotPilotIdPage() {
  if (!publicEnvironment.emailFlowsEnabled) redirect("/sign-in");
  return (
    <AuthShell
      asideDescription="Your Pilot ID is permanent. A reminder is delivered only after your account credentials are verified."
      asideTitle="Recover your pilot identity without exposing it."
      description="Enter your account email and password. If they match an active verified account, we’ll send your Pilot ID by email."
      eyebrow="Pilot identity"
      title="What’s my Pilot ID?"
    >
      <PilotIdReminderForm />
    </AuthShell>
  );
}
