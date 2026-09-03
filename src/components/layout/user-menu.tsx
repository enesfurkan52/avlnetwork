"use client";

import {
  BookOpenCheck,
  ChevronDown,
  CircleUserRound,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface PortalIdentity {
  avatarUrl?: string | null | undefined;
  displayName: string;
  email: string;
  pilotId: string;
  initials?: string | undefined;
  statusLabel?: string | undefined;
  role?:
    | "pilot"
    | "staffAdmin"
    | "superAdmin"
    | "userAdmin"
    | "contentEditor"
    | "supportAgent"
    | undefined;
}

export interface UserMenuProps {
  identity: PortalIdentity;
  onSignOut?: (() => void | Promise<void>) | undefined;
}

function getInitials(identity: PortalIdentity) {
  if (identity.initials) {
    return identity.initials.slice(0, 2).toUpperCase();
  }

  return identity.displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export function UserMenu({ identity, onSignOut }: UserMenuProps) {
  const t = useTranslations("Header");
  const administrator = identity.role && identity.role !== "pilot";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={`Open account menu for ${identity.displayName}`}
          className="public-account-trigger h-9 gap-2 rounded-full border border-transparent px-1 sm:pr-2"
          variant="ghost"
        >
          <Avatar className="border-border size-7 border">
            {identity.avatarUrl ? (
              <AvatarImage
                alt={`${identity.displayName} profile`}
                loading="eager"
                src={identity.avatarUrl}
              />
            ) : null}
            <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
              {getInitials(identity)}
            </AvatarFallback>
          </Avatar>
          <span className="hidden min-w-0 text-left md:block">
            <span className="text-foreground block max-w-36 truncate text-xs font-medium">
              {identity.displayName}
            </span>
            <span className="text-muted-foreground block font-mono text-[0.625rem]">
              {identity.pilotId}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="text-muted-foreground hidden size-3.5 md:block"
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="public-account-menu w-64 rounded-2xl"
      >
        <DropdownMenuLabel className="font-normal">
          <span className="text-foreground block truncate text-sm font-medium">
            {identity.displayName}
          </span>
          <span className="text-muted-foreground mt-0.5 block truncate text-xs">
            {identity.email}
          </span>
          <span className="text-muted-foreground mt-2 inline-flex items-center gap-1.5 font-mono text-[0.6875rem]">
            <span className="status-live size-1.5 rounded-full bg-emerald-400 text-emerald-400" />
            {identity.pilotId} · {identity.statusLabel ?? "Active"}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/dashboard">
            <LayoutDashboard aria-hidden="true" />
            {t("openDashboard")}
          </Link>
        </DropdownMenuItem>
        {administrator ? (
          <DropdownMenuItem asChild>
            <Link href="/admin/announcements">
              <ShieldCheck aria-hidden="true" />
              {t("openAdminDashboard")}
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <CircleUserRound aria-hidden="true" />
            Pilot profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings aria-hidden="true" />
            Account settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/rules">
            <BookOpenCheck aria-hidden="true" />
            Network rules
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {onSignOut ? (
          <DropdownMenuItem
            onSelect={() => void onSignOut()}
            variant="destructive"
          >
            <LogOut aria-hidden="true" />
            Sign out
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem asChild variant="destructive">
            <Link href="/sign-in">
              <LogOut aria-hidden="true" />
              Sign out
            </Link>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
