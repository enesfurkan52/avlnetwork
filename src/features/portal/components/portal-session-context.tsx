"use client";

import { createContext, type ReactNode, useContext } from "react";

import type { PortalSessionValue } from "../lib/portal-models";

const PortalSessionContext = createContext<PortalSessionValue | null>(null);

interface PortalSessionProviderProps extends PortalSessionValue {
  children: ReactNode;
}

export function PortalSessionProvider({
  children,
  session,
  user,
}: PortalSessionProviderProps) {
  return (
    <PortalSessionContext.Provider value={{ session, user }}>
      {children}
    </PortalSessionContext.Provider>
  );
}

export function usePortalSession(): PortalSessionValue {
  const value = useContext(PortalSessionContext);
  if (!value) {
    throw new Error(
      "usePortalSession must be used inside the authenticated portal.",
    );
  }

  return value;
}
