"use client";

import { useSyncExternalStore } from "react";

function connectionSaveData() {
  return Boolean(
    (
      navigator as Navigator & {
        connection?: { saveData?: boolean };
      }
    ).connection?.saveData,
  );
}

function getClientSnapshot() {
  const reducedMotion =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;
  return (
    document.hidden ||
    window.innerWidth < 640 ||
    connectionSaveData() ||
    reducedMotion
  );
}

const getServerSnapshot = () => true;

function subscribe(callback: () => void) {
  const media =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
  const connection = (
    navigator as Navigator & {
      connection?: {
        addEventListener?: (name: string, callback: () => void) => void;
        removeEventListener?: (name: string, callback: () => void) => void;
      };
    }
  ).connection;
  document.addEventListener("visibilitychange", callback);
  window.addEventListener("resize", callback, { passive: true });
  media?.addEventListener("change", callback);
  connection?.addEventListener?.("change", callback);
  return () => {
    document.removeEventListener("visibilitychange", callback);
    window.removeEventListener("resize", callback);
    media?.removeEventListener("change", callback);
    connection?.removeEventListener?.("change", callback);
  };
}

export function useHydratedReducedMotion() {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}
