"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";

import { usePublicSession } from "./public-session-context";

const guestLinks = [
  { href: "/register", labelKey: "createAccount" },
  { href: "/sign-in", labelKey: "signIn" },
  { href: "/support", labelKey: "helpCenter" },
] as const;

const pilotLinks = [
  { href: "/dashboard", labelKey: "dashboard" },
  { href: "/profile", labelKey: "pilotProfile" },
  { href: "/support", labelKey: "helpCenter" },
] as const;

export function PublicFooterPilotLinks() {
  const t = useTranslations("Footer");
  const { status } = usePublicSession();
  const links = status === "authenticated" ? pilotLinks : guestLinks;

  return (
    <div>
      <h2 className="text-foreground text-sm font-semibold">{t("pilots")}</h2>
      {status === "loading" ? (
        <div aria-hidden="true" className="mt-4 space-y-3">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-5 w-24" />
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {links.map((link) => (
            <li key={link.href}>
              <Link
                className="group text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex items-center gap-1 text-sm transition-colors focus-visible:rounded-sm focus-visible:ring-2 focus-visible:outline-none"
                href={link.href}
              >
                {t(link.labelKey as never)}
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
