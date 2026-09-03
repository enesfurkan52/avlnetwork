"use client";

import { ArrowRight, Map } from "lucide-react";
import Link from "next/link";

import { usePublicSession } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { useMessageCopy } from "@/i18n/message-copy";

export function LandingPrimaryActions({
  secondary = "radar",
}: {
  secondary?: "radar" | "docs";
}) {
  const { identity, status } = usePublicSession();
  const l = useMessageCopy();
  const authenticated = status === "authenticated";
  const admin = identity?.role && identity.role !== "pilot";
  const primaryHref = authenticated ? "/dashboard" : "/register";
  const primaryLabel = authenticated ? "Open dashboard" : "Join AVL Network";

  return (
    <>
      <Button asChild className="rounded-full" size="lg">
        <Link href={primaryHref}>
          {l(primaryLabel)}
          <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
      {admin ? (
        <Button asChild className="rounded-full" size="lg" variant="outline">
          <Link href="/admin">{l("Open admin dashboard")}</Link>
        </Button>
      ) : null}
      <Button asChild className="rounded-full" size="lg" variant="outline">
        <Link
          href={secondary === "radar" ? "/radar" : "/docs"}
          prefetch={secondary === "radar" ? false : null}
        >
          {secondary === "radar" ? <Map aria-hidden="true" /> : null}
          {l(secondary === "radar" ? "Open live radar" : "Read the docs")}
        </Link>
      </Button>
    </>
  );
}
