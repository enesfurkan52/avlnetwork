import type { Metadata } from "next";

import { AuthShell } from "@/components/layout";
import { resolveSafeReturnTo, SignInForm } from "@/features/auth";

export const metadata: Metadata = {
  title: "Sign in",
  description:
    "Sign in to your AVL Network pilot account to plan flights and review your activity.",
};

interface SignInPageProps {
  searchParams: Promise<{
    returnTo?: string | string[] | undefined;
  }>;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const params = await searchParams;
  const requestedReturnTo = Array.isArray(params.returnTo)
    ? params.returnTo[0]
    : params.returnTo;
  const returnTo = resolveSafeReturnTo(requestedReturnTo);

  return (
    <AuthShell
      asideDescription="Access your plans, flight record, statistics, and network tools from one focused pilot workspace."
      asideTitle="Pick up where your last sector ended."
      description="Use your verified AVL Network pilot credentials."
      title="Welcome back"
    >
      <SignInForm returnTo={returnTo} />
    </AuthShell>
  );
}
