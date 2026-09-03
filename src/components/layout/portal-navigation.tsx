"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import {
  isNavigationItemActive,
  portalNavigation,
  type NavigationItem,
} from "./navigation";

export interface PortalNavigationProps {
  collapsed?: boolean | undefined;
  onNavigate?: (() => void) | undefined;
}

function NavigationLink({
  collapsed,
  item,
  onNavigate,
  pathname,
}: {
  collapsed: boolean;
  item: NavigationItem;
  onNavigate?: (() => void) | undefined;
  pathname: string;
}) {
  const t = useTranslations("Navigation");
  const isActive = isNavigationItemActive(pathname, item);
  const Icon = item.icon;
  const link = (
    <Link
      aria-current={isActive ? "page" : undefined}
      aria-label={collapsed ? t(item.labelKey as never) : undefined}
      className={`group focus-visible:ring-ring relative flex min-h-11 items-center rounded-md border border-transparent text-sm font-medium transition-[color,background-color,border-color,transform] duration-[var(--avl-duration-fast)] focus-visible:ring-2 focus-visible:outline-none motion-reduce:transform-none ${
        collapsed ? "justify-center px-2" : "gap-3 px-3"
      } ${
        isActive
          ? "border-primary/20 bg-primary/10 text-primary shadow-[inset_0_1px_0_rgb(255_255_255/0.035)]"
          : "text-muted-foreground hover:border-border-subtle hover:bg-accent hover:text-foreground lg:hover:translate-x-0.5"
      }`}
      href={item.href}
      {...(onNavigate ? { onClick: onNavigate } : {})}
    >
      <span
        aria-hidden="true"
        className={`bg-primary absolute top-2 bottom-2 left-0 w-0.5 rounded-r-full transition-opacity ${
          isActive ? "opacity-100" : "opacity-0"
        }`}
      />
      <Icon aria-hidden="true" className="size-[1.125rem] shrink-0" />
      {collapsed ? null : (
        <span className="truncate">{t(item.labelKey as never)}</span>
      )}
    </Link>
  );

  if (!collapsed) {
    return link;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{t(item.labelKey as never)}</TooltipContent>
    </Tooltip>
  );
}

export function PortalNavigation({
  collapsed = false,
  onNavigate,
}: PortalNavigationProps) {
  const pathname = usePathname();
  const t = useTranslations("Navigation");

  return (
    <nav aria-label={t("portal")} className="space-y-6">
      {portalNavigation.map((group) => (
        <div key={group.label}>
          {collapsed ? (
            <span
              aria-hidden="true"
              className="bg-border mx-auto mb-2 block h-px w-7"
            />
          ) : (
            <p className="text-muted-foreground/80 mb-2 px-3 text-[0.6875rem] font-semibold tracking-[0.14em] uppercase">
              {t(group.labelKey as never)}
            </p>
          )}
          <ul className="space-y-1">
            {group.items.map((item) => (
              <li key={item.href}>
                <NavigationLink
                  collapsed={collapsed}
                  item={item}
                  onNavigate={onNavigate}
                  pathname={pathname}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
