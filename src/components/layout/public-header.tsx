"use client";

import { Menu, MoveRight, Radar } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { Brand } from "@/components/brand";
import { Reveal } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

import {
  isNavigationItemActive,
  publicNavigation,
  type NavigationItem,
} from "./navigation";
import { usePublicSession } from "./public-session-context";
import { UserMenu } from "./user-menu";

function PublicNavigationLink({
  item,
  pathname,
  mobile = false,
}: {
  item: NavigationItem;
  pathname?: string;
  mobile?: boolean;
}) {
  const t = useTranslations("Navigation");
  const isActive = pathname ? isNavigationItemActive(pathname, item) : false;
  const Icon = item.icon;
  const href =
    pathname?.startsWith("/tr") && item.href.startsWith("/")
      ? item.href === "/"
        ? "/tr"
        : `/tr${item.href}`
      : item.href;

  if (mobile) {
    return (
      <SheetClose asChild>
        <Link
          aria-current={isActive ? "page" : undefined}
          className="group hover:border-primary/20 hover:bg-accent/70 focus-visible:ring-ring flex min-h-16 items-center gap-4 rounded-2xl border border-transparent px-3 py-2.5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
          href={href}
          prefetch={item.href === "/radar" ? false : null}
        >
          <span className="surface-quiet text-primary flex size-10 shrink-0 items-center justify-center rounded-xl border">
            <Icon aria-hidden="true" className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="text-foreground block font-medium">
              {t(item.labelKey as never)}
            </span>
            <span className="text-muted-foreground mt-0.5 block text-xs leading-relaxed">
              {item.descriptionKey
                ? t(item.descriptionKey as never)
                : item.description}
            </span>
          </span>
        </Link>
      </SheetClose>
    );
  }

  return (
    <Link
      aria-current={isActive ? "page" : undefined}
      className="public-navigation-link text-muted-foreground hover:text-foreground focus-visible:ring-ring aria-[current=page]:text-foreground relative rounded-full px-3 py-1.5 text-[0.8125rem] font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
      href={href}
      prefetch={item.href === "/radar" ? false : null}
    >
      {t(item.labelKey as never)}
    </Link>
  );
}

function PublicNavigationLinks({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();

  return publicNavigation.map((item) => (
    <PublicNavigationLink
      item={item}
      key={item.href}
      mobile={mobile}
      pathname={pathname}
    />
  ));
}

function PublicNavigationFallback({ mobile = false }: { mobile?: boolean }) {
  return publicNavigation.map((item) => (
    <PublicNavigationLink item={item} key={item.href} mobile={mobile} />
  ));
}

export function PublicHeader() {
  const { identity, onSignOut, status } = usePublicSession();
  const pathname = usePathname();
  const t = useTranslations("Header");
  const navigationT = useTranslations("Navigation");
  const overlaysLanding = pathname === "/" || pathname === "/tr";

  return (
    <header
      className={`public-header-shell z-[var(--z-navigation)] ${
        overlaysLanding ? "absolute inset-x-0 top-0" : "sticky top-0"
      }`}
    >
      <Reveal
        amount={0.01}
        className="public-header-glass relative mx-auto flex h-14 max-w-[90rem] items-center justify-between gap-4 px-3 sm:px-4 lg:px-5"
        distance={-10}
        duration={0.46}
      >
        <Link
          aria-label={t("home")}
          className="focus-visible:ring-ring inline-flex shrink-0 items-center gap-3 rounded-full focus-visible:ring-2 focus-visible:outline-none"
          href="/"
        >
          <Brand
            className="[&_img]:brightness-110 [&_img]:saturate-125"
            href={null}
            imageLoading="eager"
            size="md"
          />
          <span className="hidden text-[0.6875rem] font-semibold tracking-[0.2em] whitespace-nowrap text-[#73dcd3] md:inline">
            AVIATION LOUNGE
          </span>
        </Link>

        <nav
          aria-label={navigationT("primary")}
          className="hidden items-center lg:flex xl:absolute xl:left-1/2 xl:-translate-x-1/2"
        >
          <Suspense fallback={<PublicNavigationFallback />}>
            <PublicNavigationLinks />
          </Suspense>
        </nav>

        <div className="hidden items-center gap-1.5 lg:flex">
          {status === "loading" ? (
            <>
              <Skeleton className="h-9 w-32 rounded-full" />
              <Skeleton className="size-9 rounded-full" />
            </>
          ) : status === "authenticated" && identity ? (
            <>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    asChild
                    aria-label={t("openRadar")}
                    className="rounded-full"
                    size="icon-sm"
                    variant="ghost"
                  >
                    <Link href="/radar" prefetch={false}>
                      <Radar aria-hidden="true" />
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("openLiveRadar")}</TooltipContent>
              </Tooltip>
              <Button asChild className="rounded-full" size="sm">
                <Link href="/dashboard">
                  {t("openDashboard")}
                  <MoveRight aria-hidden="true" />
                </Link>
              </Button>
              <UserMenu identity={identity} onSignOut={onSignOut} />
            </>
          ) : (
            <>
              <Button
                asChild
                className="rounded-full"
                size="sm"
                variant="ghost"
              >
                <Link href="/sign-in">{t("signIn")}</Link>
              </Button>
              <Button asChild className="rounded-full" size="sm">
                <Link href="/register">
                  {t("join")}
                  <MoveRight aria-hidden="true" />
                </Link>
              </Button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 lg:hidden">
          {status === "loading" ? (
            <Skeleton className="mr-1 size-10 rounded-full" />
          ) : status === "authenticated" && identity ? (
            <>
              <Button
                asChild
                aria-label={t("openRadar")}
                className="rounded-full"
                size="icon-sm"
                variant="ghost"
              >
                <Link href="/radar" prefetch={false}>
                  <Radar aria-hidden="true" />
                </Link>
              </Button>
              <UserMenu identity={identity} onSignOut={onSignOut} />
            </>
          ) : null}

          <Sheet>
            <SheetTrigger asChild>
              <Button
                aria-label={t("openMenu")}
                className="rounded-full"
                size="icon-sm"
                variant="outline"
              >
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent
              className="public-mobile-menu flex h-dvh w-[min(92vw,24rem)] flex-col rounded-l-[2rem] p-0"
              side="right"
            >
              <SheetHeader className="border-border border-b px-5 py-5 text-left">
                <SheetTitle>
                  <Brand href={null} />
                </SheetTitle>
                <SheetDescription>{t("tagline")}</SheetDescription>
              </SheetHeader>

              <nav
                aria-label={navigationT("mobile")}
                className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
              >
                <Suspense fallback={<PublicNavigationFallback mobile />}>
                  <PublicNavigationLinks mobile />
                </Suspense>
              </nav>

              <div className="border-border space-y-2 border-t p-5">
                {status === "loading" ? (
                  <>
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                  </>
                ) : status === "authenticated" ? (
                  <>
                    <SheetClose asChild>
                      <Button asChild className="w-full" variant="outline">
                        <Link href="/radar" prefetch={false}>
                          <Radar aria-hidden="true" />
                          {t("openLiveRadar")}
                        </Link>
                      </Button>
                    </SheetClose>
                    <SheetClose asChild>
                      <Button asChild className="w-full">
                        <Link href="/dashboard">{t("openDashboard")}</Link>
                      </Button>
                    </SheetClose>
                    {identity?.role && identity.role !== "pilot" ? (
                      <SheetClose asChild>
                        <Button asChild className="w-full" variant="outline">
                          <Link href="/admin/announcements">
                            {t("openAdminDashboard")}
                          </Link>
                        </Button>
                      </SheetClose>
                    ) : null}
                    <SheetClose asChild>
                      <Button asChild className="w-full" variant="outline">
                        <Link href="/profile">{t("viewProfile")}</Link>
                      </Button>
                    </SheetClose>
                  </>
                ) : (
                  <>
                    <SheetClose asChild>
                      <Button asChild className="w-full" variant="outline">
                        <Link href="/sign-in">{t("signIn")}</Link>
                      </Button>
                    </SheetClose>
                    <SheetClose asChild>
                      <Button asChild className="w-full">
                        <Link href="/register">{t("join")}</Link>
                      </Button>
                    </SheetClose>
                  </>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </Reveal>
    </header>
  );
}
