import { ArrowUpRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { AdminGlobalSearch } from "@/features/admin/admin-global-search";
import { AdminNavigation } from "@/features/admin/admin-navigation";
import { requireAdminPage } from "@/server/admin-page";
import {
  hasAdminPermission,
  type AdminPermission,
} from "@/server/admin-permissions";
import { formatPilotId } from "@/server/security";

const links = [
  { href: "/admin", permission: "metrics.read" },
  { href: "/admin/reviews", permission: "reviews.read" },
  { href: "/admin/users", permission: "users.read" },
  { href: "/admin/announcements", permission: "content.manage" },
  { href: "/admin/releases", permission: "releases.manage" },
  { href: "/admin/faqs", permission: "content.manage" },
  { href: "/admin/documentation", permission: "content.manage" },
  { href: "/admin/support", permission: "support.manage" },
  { href: "/admin/retention", permission: "audit.read" },
] as const;

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  await connection();
  const auth = await requireAdminPage();
  const t = await getTranslations("Admin");
  const allowedHrefs = links
    .filter((item) =>
      hasAdminPermission(auth.user.role, item.permission as AdminPermission),
    )
    .map((item) => item.href);
  const profile = auth.user.profile!;

  return (
    <div className="admin-shell min-h-dvh bg-[#050505] text-zinc-100">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/7 bg-[#070707] p-4 lg:flex">
        <div className="flex items-center gap-3 border-b border-white/7 px-1 pb-5">
          <Brand href="/admin" imageLoading="eager" size="sm" />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-zinc-100">
              Operations
            </p>
            <p className="mt-0.5 text-[10px] tracking-[.14em] text-zinc-600 uppercase">
              Control center
            </p>
          </div>
        </div>

        <div className="mt-5 min-h-0 flex-1 overflow-y-auto">
          <p className="mb-2 px-3 text-[10px] font-semibold tracking-[.16em] text-zinc-700 uppercase">
            {t("navigation")}
          </p>
          <AdminNavigation allowedHrefs={allowedHrefs} />
        </div>

        <div className="mt-4 rounded-2xl border border-white/7 bg-white/[.025] p-3">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl border border-sky-400/15 bg-sky-400/8 text-sky-300">
              <ShieldCheck aria-hidden className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {profile.displayName}
              </p>
              <p className="truncate font-mono text-[10px] text-zinc-600">
                {formatPilotId(profile.pilotNumber)} ·{" "}
                {auth.user.role.replaceAll("_", " ")}
              </p>
            </div>
          </div>
          <Button
            asChild
            className="mt-3 w-full justify-between rounded-xl border-white/8 bg-black/30 text-zinc-400 hover:bg-white/5 hover:text-white"
            size="sm"
            variant="outline"
          >
            <Link href="/dashboard">
              Pilot dashboard
              <ArrowUpRight aria-hidden />
            </Link>
          </Button>
        </div>
      </aside>

      <div className="min-h-dvh lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-white/7 bg-[#050505]/92 backdrop-blur-xl">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <div className="shrink-0 lg:hidden">
              <Brand href="/admin" imageLoading="eager" size="sm" />
            </div>
            <div className="mx-auto w-full max-w-2xl">
              <AdminGlobalSearch />
            </div>
            <div className="hidden shrink-0 items-center gap-2 sm:flex">
              <span className="rounded-lg border border-white/7 bg-white/[.025] px-2.5 py-1.5 font-mono text-[10px] text-zinc-500">
                {formatPilotId(profile.pilotNumber)}
              </span>
              <span className="size-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,.7)]" />
            </div>
          </div>
          <AdminNavigation allowedHrefs={allowedHrefs} compact />
        </header>
        <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
