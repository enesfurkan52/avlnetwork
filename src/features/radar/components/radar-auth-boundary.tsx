"use client";

import type { ReactNode } from "react";

import { ProtectedSessionBoundary } from "@/features/portal";

export function RadarAuthBoundary({ children }: { children: ReactNode }) {
  return <ProtectedSessionBoundary>{() => children}</ProtectedSessionBoundary>;
}
