"use client";

import { ArrowRight, Send, UserRound } from "lucide-react";
import Link from "next/link";

import { usePublicSession } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function LandingAccountCta() {
  const { status } = usePublicSession();

  if (status === "loading") {
    return (
      <>
        <div className="max-w-2xl" role="status">
          <span className="sr-only">Loading account actions</span>
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mt-4 h-10 w-full max-w-xl" />
          <Skeleton className="mt-4 h-6 w-full max-w-lg" />
        </div>
        <div aria-hidden="true" className="mt-8 flex gap-3 lg:mt-0">
          <Skeleton className="h-11 w-40" />
          <Skeleton className="h-11 w-40" />
        </div>
      </>
    );
  }

  const authenticated = status === "authenticated";

  return (
    <>
      <div className="max-w-2xl">
        <p className="text-primary font-mono text-xs font-semibold tracking-[0.18em] uppercase">
          {authenticated ? "Pilot workspace" : "Ready for departure"}
        </p>
        <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
          {authenticated
            ? "Your next flight is ready to plan."
            : "Your next flight deserves a better home."}
        </h2>
        <p className="text-muted-foreground mt-4 leading-7">
          {authenticated
            ? "Continue to your dashboard or review your AVL Network pilot profile."
            : "Create your pilot account and begin with the current AVL Network platform."}
        </p>
      </div>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row lg:mt-0 lg:shrink-0">
        <Button asChild size="lg">
          <Link href={authenticated ? "/dashboard" : "/register"}>
            {authenticated ? "Open dashboard" : "Join AVL Network"}
            {authenticated ? (
              <ArrowRight aria-hidden="true" />
            ) : (
              <Send aria-hidden="true" />
            )}
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href={authenticated ? "/profile" : "/sign-in"}>
            {authenticated ? <UserRound aria-hidden="true" /> : null}
            {authenticated ? "View pilot profile" : "Sign in"}
          </Link>
        </Button>
      </div>
    </>
  );
}
