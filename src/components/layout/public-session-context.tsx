"use client";

import { createContext, type ReactNode, useContext } from "react";

import type { PortalIdentity } from "./user-menu";

export type PublicSessionStatus = "authenticated" | "guest" | "loading";

export interface PublicSessionContextValue {
  identity: PortalIdentity | null;
  isSigningOut: boolean;
  onSignOut: () => Promise<void>;
  status: PublicSessionStatus;
}

const PublicSessionContext = createContext<PublicSessionContextValue | null>(
  null,
);

export function PublicSessionProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: PublicSessionContextValue;
}) {
  return (
    <PublicSessionContext.Provider value={value}>
      {children}
    </PublicSessionContext.Provider>
  );
}

export function usePublicSession() {
  const value = useContext(PublicSessionContext);

  if (!value) {
    throw new Error(
      "usePublicSession must be used within PublicSessionProvider",
    );
  }

  return value;
}
