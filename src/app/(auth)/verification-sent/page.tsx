import { MailCheck } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { publicEnvironment } from "@/lib/env";

export default function VerificationSentPage() {
  if (!publicEnvironment.emailFlowsEnabled) redirect("/sign-in");
  return (
    <AuthShell
      title="Check your email"
      description="Pilot ID is assigned only after verification and activation."
      asideTitle="One final identity check."
      asideDescription="Open the verification link before attempting to sign in."
    >
      <div className="space-y-6">
        <Alert variant="success">
          <MailCheck aria-hidden="true" />
          <AlertTitle>Verification required</AlertTitle>
          <AlertDescription>
            A verification link has been prepared. In development, find it in
            the server console.
          </AlertDescription>
        </Alert>
        <Button asChild className="w-full">
          <Link href="/sign-in">Return to sign in</Link>
        </Button>
      </div>
    </AuthShell>
  );
}
