"use client";

import {
  ArchiveRestore,
  BookOpenText,
  CircleHelp,
  LayoutDashboard,
  Megaphone,
  MessagesSquare,
  PackageCheck,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const navigationItems = [
  { label: "overview", href: "/admin", icon: LayoutDashboard },
  { label: "reviews", href: "/admin/reviews", icon: ShieldCheck },
  { label: "users", href: "/admin/users", icon: Users },
  { label: "announcements", href: "/admin/announcements", icon: Megaphone },
  { label: "releases", href: "/admin/releases", icon: PackageCheck },
  { label: "faqs", href: "/admin/faqs", icon: CircleHelp },
  { label: "documentation", href: "/admin/documentation", icon: BookOpenText },
  { label: "support", href: "/admin/support", icon: MessagesSquare },
  { label: "retention", href: "/admin/retention", icon: ArchiveRestore },
] as const;

export function AdminNavigation({
  allowedHrefs,
  compact = false,
}: {
  allowedHrefs: readonly string[];
  compact?: boolean;
}) {
  const pathname = usePathname();
  const t = useTranslations("Admin");
  const items = navigationItems.filter((item) =>
    allowedHrefs.includes(item.href),
  );

  if (compact) {
    return (
      <nav
        aria-label={t("navigation")}
        className="admin-mobile-navigation flex gap-1 overflow-x-auto px-4 pb-3 lg:hidden"
      >
        {items.map(({ href, icon: Icon, label }) => {
          const active =
            href === "/admin" ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors",
                active
                  ? "border-white/14 bg-white/9 text-white"
                  : "border-transparent text-zinc-500 hover:bg-white/5 hover:text-zinc-200",
              )}
              href={href}
              key={href}
            >
              <Icon aria-hidden className="size-3.5" />
              {t(label)}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label={t("navigation")} className="space-y-1">
      {items.map(({ href, icon: Icon, label }) => {
        const active =
          href === "/admin" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-medium transition-all",
              active
                ? "border-white/12 bg-white/8 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.05)]"
                : "border-transparent text-zinc-500 hover:border-white/7 hover:bg-white/[.035] hover:text-zinc-200",
            )}
            href={href}
            key={href}
          >
            <span
              className={cn(
                "flex size-8 items-center justify-center rounded-lg border transition-colors",
                active
                  ? "border-sky-400/20 bg-sky-400/10 text-sky-300"
                  : "border-white/7 bg-black/20 text-zinc-500 group-hover:text-zinc-300",
              )}
            >
              <Icon aria-hidden className="size-4" />
            </span>
            {t(label)}
          </Link>
        );
      })}
    </nav>
  );
}
