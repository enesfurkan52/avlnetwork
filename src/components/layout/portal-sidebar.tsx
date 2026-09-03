"use client";

import { ChevronLeft, ChevronRight, Download, RadioTower } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Suspense } from "react";

import { Brand, BrandMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { PortalNavigation } from "./portal-navigation";

export interface PortalSidebarProps {
  collapsed?: boolean | undefined;
  mobile?: boolean | undefined;
  onNavigate?: (() => void) | undefined;
  onToggle?: (() => void) | undefined;
}

export function PortalSidebar({
  collapsed = false,
  mobile = false,
  onNavigate,
  onToggle,
}: PortalSidebarProps) {
  const isCollapsed = mobile ? false : collapsed;
  const t = useTranslations("Portal");
  const headerT = useTranslations("Header");

  return (
    <div className="bg-sidebar flex h-full min-h-0 flex-col shadow-[inset_-1px_0_0_var(--border-highlight)]">
      <div
        className={`border-border flex h-18 shrink-0 items-center border-b ${
          isCollapsed ? "justify-center px-3" : "justify-between px-5"
        }`}
      >
        <Link
          aria-label={headerT("home")}
          className="focus-visible:ring-ring rounded-md focus-visible:ring-2 focus-visible:outline-none"
          href="/"
          {...(onNavigate ? { onClick: onNavigate } : {})}
        >
          {isCollapsed ? (
            <BrandMark className="size-9" />
          ) : (
            <Brand href={null} />
          )}
        </Link>
      </div>

      <div
        className={`min-h-0 flex-1 scrollbar-thin overflow-y-auto py-5 ${isCollapsed ? "px-2.5" : "px-3"}`}
      >
        <Suspense
          fallback={
            <div aria-hidden="true" className="space-y-3 px-2 py-1">
              {Array.from({ length: 6 }, (_, index) => (
                <div
                  className={`bg-muted h-9 animate-pulse rounded-md motion-reduce:animate-none ${
                    isCollapsed
                      ? "w-full"
                      : index % 2 === 0
                        ? "w-full"
                        : "w-4/5"
                  }`}
                  key={index}
                />
              ))}
            </div>
          }
        >
          <PortalNavigation collapsed={isCollapsed} onNavigate={onNavigate} />
        </Suspense>
      </div>

      <div
        className={`border-border shrink-0 border-t p-3 ${isCollapsed ? "space-y-2" : "space-y-3"}`}
      >
        <div className={isCollapsed ? "flex justify-center" : ""}></div>
        {isCollapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                aria-label={t("download")}
                className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring flex size-11 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
                href="/downloads"
              >
                <Download aria-hidden="true" className="size-[1.125rem]" />
              </Link>
            </TooltipTrigger>
            <TooltipContent side="right">{t("download")}</TooltipContent>
          </Tooltip>
        ) : (
          <Link
            className="surface-quiet text-muted-foreground hover:border-primary/30 hover:text-foreground focus-visible:ring-ring flex min-h-11 items-center gap-3 rounded-md border px-3 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
            href="/downloads"
            {...(onNavigate ? { onClick: onNavigate } : {})}
          >
            <Download
              aria-hidden="true"
              className="text-primary size-[1.125rem]"
            />
            <span>{t("download")}</span>
          </Link>
        )}

        {isCollapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <div
                aria-label={t("servicesAvailable")}
                className="flex h-9 items-center justify-center"
                role="status"
              >
                <span className="status-live size-2 rounded-full bg-emerald-400 text-emerald-400 shadow-[0_0_0_4px_rgba(52,211,153,0.1)]" />
              </div>
            </TooltipTrigger>
            <TooltipContent side="right">
              {t("servicesAvailable")}
            </TooltipContent>
          </Tooltip>
        ) : (
          <div
            className="text-muted-foreground flex items-center gap-2 px-3 text-xs"
            role="status"
          >
            <RadioTower
              aria-hidden="true"
              className="size-3.5 text-emerald-400"
            />
            {t("servicesAvailable")}
          </div>
        )}

        {!mobile && onToggle ? (
          <Button
            aria-label={isCollapsed ? t("expandSidebar") : t("collapseSidebar")}
            className="w-full"
            onClick={onToggle}
            size={isCollapsed ? "icon" : "sm"}
            variant="ghost"
          >
            {isCollapsed ? (
              <ChevronRight aria-hidden="true" />
            ) : (
              <>
                <ChevronLeft aria-hidden="true" />
                {t("collapseSidebar")}
              </>
            )}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
