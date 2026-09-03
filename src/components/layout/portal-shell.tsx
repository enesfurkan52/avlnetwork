"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useState } from "react";

import { Reveal, RevealScope } from "@/components/motion";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import type { BreadcrumbItem } from "./breadcrumbs";
import type { PortalNotification } from "./notification-control";
import { PortalSidebar } from "./portal-sidebar";
import { PortalTopbar } from "./portal-topbar";
import { SkipLink } from "./skip-link";
import type { PortalIdentity } from "./user-menu";

export interface PortalShellProps {
  breadcrumbs?: readonly BreadcrumbItem[] | undefined;
  children: ReactNode;
  contentClassName?: string | undefined;
  identity: PortalIdentity;
  notifications?: readonly PortalNotification[] | undefined;
  onMarkAllNotificationsRead?: (() => void | Promise<void>) | undefined;
  onSignOut?: (() => void | Promise<void>) | undefined;
}

export function PortalShell({
  breadcrumbs,
  children,
  contentClassName,
  identity,
  notifications,
  onMarkAllNotificationsRead,
  onSignOut,
}: PortalShellProps) {
  const pathname = usePathname();
  const t = useTranslations("Navigation");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const localizedPathname = pathname.replace(/^\/tr(?=\/|$)/, "") || "/";
  const revealDisabled =
    localizedPathname === "/flight-plan" ||
    localizedPathname.startsWith("/flight-plan/");

  return (
    <RevealScope disabled={revealDisabled}>
      <div className="bg-background text-foreground min-h-dvh">
        <SkipLink />
        <div className="flex min-h-dvh">
          <aside
            aria-label={t("portal")}
            className={`border-sidebar-border sticky top-0 hidden h-dvh shrink-0 border-r transition-[width] duration-[var(--avl-duration-normal)] motion-reduce:transition-none lg:block ${
              sidebarCollapsed ? "w-18" : "w-64"
            }`}
          >
            <Reveal
              amount={0.01}
              className="h-full"
              distance={-8}
              duration={0.46}
            >
              <PortalSidebar
                collapsed={sidebarCollapsed}
                onToggle={() => setSidebarCollapsed((current) => !current)}
              />
            </Reveal>
          </aside>

          <div className="min-w-0 flex-1">
            <PortalTopbar
              breadcrumbs={breadcrumbs}
              identity={identity}
              notifications={notifications}
              onMarkAllNotificationsRead={onMarkAllNotificationsRead}
              onOpenMobileNavigation={() => setMobileNavigationOpen(true)}
              onSignOut={onSignOut}
            />
            <main
              className={
                contentClassName ??
                "mx-auto w-full max-w-[96rem] px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-9"
              }
              id="main-content"
              tabIndex={-1}
            >
              <Reveal amount={0.01} distance={16}>
                {children}
              </Reveal>
            </main>
          </div>
        </div>

        <Sheet
          open={mobileNavigationOpen}
          onOpenChange={setMobileNavigationOpen}
        >
          <SheetContent
            className="h-dvh w-[min(88vw,20rem)] overflow-hidden p-0"
            side="left"
          >
            <SheetHeader className="sr-only">
              <SheetTitle>{t("portal")}</SheetTitle>
              <SheetDescription>{t("portalDescription")}</SheetDescription>
            </SheetHeader>
            <PortalSidebar
              mobile
              onNavigate={() => setMobileNavigationOpen(false)}
            />
          </SheetContent>
        </Sheet>
      </div>
    </RevealScope>
  );
}
