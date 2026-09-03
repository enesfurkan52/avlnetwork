import type { ReactNode } from "react";

import { AuthBoundary } from "@/features/portal";

export default function PortalLayout({ children }: { children: ReactNode }) {
  return <AuthBoundary>{children}</AuthBoundary>;
}
