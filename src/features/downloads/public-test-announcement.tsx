"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, FlaskConical, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { usePublicSession } from "@/components/layout/public-session-context";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";

import { resolvePilotClientDownloadUrl } from "./download-url";

export const publicTestAnnouncementStorageKey =
  "avl:public-test-welcome:dismissed:v1";

const storageEventName = "avl:public-test-welcome:storage";

function readDismissedState() {
  try {
    return (
      window.localStorage.getItem(publicTestAnnouncementStorageKey) === "1"
    );
  } catch {
    return false;
  }
}

function subscribeToDismissedState(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(storageEventName, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(storageEventName, onStoreChange);
  };
}

export function PublicTestAnnouncement() {
  const { status } = usePublicSession();
  const dismissedInStorage = useSyncExternalStore(
    subscribeToDismissedState,
    readDismissedState,
    () => true,
  );
  const [dismissedInSession, setDismissedInSession] = useState(false);
  const shouldLoadRelease =
    status === "guest" && !dismissedInStorage && !dismissedInSession;
  const releaseQuery = useQuery({
    enabled: shouldLoadRelease,
    queryFn: () => services.downloads.getCurrentRelease(),
    queryKey: queryKeys.downloads.currentRelease,
  });
  const release = releaseQuery.data?.release ?? null;
  const downloadUrl = release
    ? resolvePilotClientDownloadUrl(release, undefined)
    : null;
  const open = Boolean(
    shouldLoadRelease &&
    release?.distribution === "publicTest" &&
    release.isDownloadConfigured &&
    downloadUrl,
  );

  function dismiss() {
    setDismissedInSession(true);
    try {
      window.localStorage.setItem(publicTestAnnouncementStorageKey, "1");
      window.dispatchEvent(new Event(storageEventName));
    } catch {
      // The current page session still stays dismissed when storage is blocked.
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) dismiss();
      }}
    >
      <DialogContent
        className="overflow-hidden p-0 sm:max-w-xl"
        style={{ animation: "none" }}
      >
        <div className="relative border-b border-white/10 bg-[radial-gradient(circle_at_top_right,rgba(102,217,207,.2),transparent_48%),linear-gradient(135deg,#081728,#050a12)] px-5 pt-7 pb-6 sm:px-7">
          <div
            aria-hidden="true"
            className="bg-primary/12 text-primary border-primary/25 mb-5 flex size-12 items-center justify-center rounded-2xl border"
          >
            <FlaskConical className="size-6" />
          </div>
          <Badge variant="info">AVLpilot public test</Badge>
          <DialogHeader className="mt-4">
            <DialogTitle className="text-2xl tracking-[-.035em] sm:text-3xl">
              AVLpilot {release?.version} Public Test is live.
            </DialogTitle>
            <DialogDescription className="max-w-lg text-sm leading-7 text-slate-300 sm:text-base">
              Connect Microsoft Flight Simulator 2020/2024 with AVLpilot or
              X-Plane 11/12 with AVLxPilot, fly with live traffic, and help
              shape the network from day one.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="space-y-5 px-5 pb-5 sm:px-7 sm:pb-7">
          <div className="border-warning/25 bg-warning/7 rounded-xl border p-4">
            <p className="text-sm leading-6 text-amber-100/85">
              Public test for Windows x64. The installer is currently unsigned,
              so Windows may display a security warning.
            </p>
          </div>

          <DialogFooter className="sm:justify-start">
            <Button asChild size="lg">
              <a
                href={downloadUrl ?? undefined}
                onClick={dismiss}
                rel="noopener noreferrer"
              >
                <ArrowDownToLine aria-hidden="true" />
                Download AVLpilot {release?.version}
              </a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/register" onClick={dismiss}>
                <UserPlus aria-hidden="true" />
                Join AVL Network
              </Link>
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
