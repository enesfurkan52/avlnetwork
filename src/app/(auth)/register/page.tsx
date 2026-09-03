import type { Metadata } from "next";

import { AuthShell } from "@/components/layout";
import { RegistrationForm } from "@/features/auth";

export const metadata: Metadata = {
  title: "Create pilot account",
  description:
    "Create your AVL Network pilot identity and choose your preferred flight simulator.",
};

export default function RegisterPage() {
  return (
    <AuthShell
      asideDescription="Establish your pilot identity, choose your simulator, and prepare a workspace for every flight that follows."
      asideTitle="One identity for every sector."
      description="Set up your private account details and the identity other pilots will see."
      eyebrow="Network registration"
      title="Create your pilot account"
      wide
    >
      <RegistrationForm />
    </AuthShell>
  );
}
