"use client";

import { Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/motion";

import { Breadcrumbs, type BreadcrumbItem } from "./breadcrumbs";
import {
  NotificationControl,
  type PortalNotification,
} from "./notification-control";
import { UserMenu, type PortalIdentity } from "./user-menu";

export interface PortalTopbarProps {
  breadcrumbs?: readonly BreadcrumbItem[] | undefined;
  identity: PortalIdentity;
  notifications?: readonly PortalNotification[] | undefined;
  onMarkAllNotificationsRead?: (() => void | Promise<void>) | undefined;
  onOpenMobileNavigation: () => void;
  onSignOut?: (() => void | Promise<void>) | undefined;
}

function BreadcrumbFallback() {
  return (
    <div
      aria-hidden="true"
      className="bg-muted h-4 w-32 animate-pulse rounded motion-reduce:animate-none"
    />
  );
}

export function PortalTopbar({
  breadcrumbs,
  identity,
  notifications,
  onMarkAllNotificationsRead,
  onOpenMobileNavigation,
  onSignOut,
}: PortalTopbarProps) {
  const t = useTranslations("Portal");
  return (
    <header className="glass-navigation sticky top-0 z-[var(--z-navigation)] flex h-18 items-center gap-2 border-b px-3 sm:gap-4 sm:px-6 lg:px-8">
      <Reveal
        amount={0.01}
        className="flex min-w-0 flex-1 items-center gap-2 sm:gap-4"
        distance={-8}
        duration={0.46}
      >
        <Button
          aria-label={t("openNavigation")}
          className="shrink-0 lg:hidden"
          onClick={onOpenMobileNavigation}
          size="icon"
          variant="ghost"
        >
          <Menu aria-hidden="true" />
        </Button>

        <div className="min-w-0 flex-1">
          <Suspense fallback={<BreadcrumbFallback />}>
            <Breadcrumbs items={breadcrumbs} />
          </Suspense>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <NotificationControl
            notifications={notifications}
            onMarkAllRead={onMarkAllNotificationsRead}
          />
          <span
            aria-hidden="true"
            className="bg-border mx-1 h-6 w-px sm:mx-2"
          />
          <UserMenu identity={identity} onSignOut={onSignOut} />
        </div>
      </Reveal>
    </header>
  );
}
