"use client";

import { Bell, CheckCheck, Megaphone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface PortalNotification {
  id: string;
  title: string;
  description: string;
  timestampLabel: string;
  href?: string | undefined;
  unread?: boolean | undefined;
}

export interface NotificationControlProps {
  notifications?: readonly PortalNotification[] | undefined;
  onMarkAllRead?: (() => void | Promise<void>) | undefined;
}

export function NotificationControl({
  notifications = [],
  onMarkAllRead,
}: NotificationControlProps) {
  const [readNotificationIds, setReadNotificationIds] = useState<
    ReadonlySet<string>
  >(new Set());
  const items = notifications.map((item) => ({
    ...item,
    unread: Boolean(item.unread && !readNotificationIds.has(item.id)),
  }));
  const unreadCount = items.filter((item) => item.unread).length;

  function markAllRead() {
    setReadNotificationIds(new Set(notifications.map((item) => item.id)));
    if (onMarkAllRead) {
      void onMarkAllRead();
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
          className="relative"
          size="icon"
          variant="ghost"
        >
          <Bell aria-hidden="true" />
          {unreadCount > 0 ? (
            <span className="absolute top-2 right-2 flex size-2">
              <span className="bg-primary absolute inline-flex size-full animate-ping rounded-full opacity-50 motion-reduce:animate-none" />
              <span className="bg-primary relative inline-flex size-2 rounded-full" />
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-[min(23rem,calc(100vw-2rem))] p-0"
      >
        <div className="flex items-center justify-between gap-4 px-4 py-3">
          <DropdownMenuLabel className="p-0">Notifications</DropdownMenuLabel>
          {unreadCount > 0 ? (
            <button
              className="text-primary hover:bg-primary/10 focus-visible:ring-ring inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
              onClick={markAllRead}
              type="button"
            >
              <CheckCheck aria-hidden="true" className="size-3.5" />
              Mark all read
            </button>
          ) : null}
        </div>
        <DropdownMenuSeparator className="m-0" />

        <div className="max-h-80 overflow-y-auto p-1">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <Bell
                aria-hidden="true"
                className="text-muted-foreground mx-auto size-5"
              />
              <p className="mt-2 text-sm font-medium">You are all caught up</p>
              <p className="text-muted-foreground mt-1 text-xs">
                New network updates will appear here.
              </p>
            </div>
          ) : (
            items.map((item) => {
              const content = (
                <>
                  <span className="bg-primary mt-1 size-2 shrink-0 rounded-full opacity-0 group-data-[unread=true]:opacity-100" />
                  <span className="min-w-0 flex-1">
                    <span className="text-foreground block text-sm font-medium">
                      {item.title}
                    </span>
                    <span className="text-muted-foreground mt-1 block text-xs leading-5">
                      {item.description}
                    </span>
                    <span className="text-muted-foreground/80 mt-1.5 block font-mono text-[0.6875rem]">
                      {item.timestampLabel}
                    </span>
                  </span>
                </>
              );

              return item.href ? (
                <DropdownMenuItem asChild key={item.id}>
                  <Link
                    className="group items-start gap-3 p-3"
                    data-unread={item.unread}
                    href={item.href}
                  >
                    {content}
                  </Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  className="group items-start gap-3 p-3"
                  data-unread={item.unread}
                  key={item.id}
                >
                  {content}
                </DropdownMenuItem>
              );
            })
          )}
        </div>

        <DropdownMenuSeparator className="m-0" />
        <DropdownMenuItem asChild className="m-1 justify-center">
          <Link href="/announcements">
            <Megaphone aria-hidden="true" />
            View all announcements
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
