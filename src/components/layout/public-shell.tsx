import type { ReactNode } from "react";

import { PublicFooter } from "./public-footer";
import { PublicHeader } from "./public-header";
import { SkipLink } from "./skip-link";

export interface PublicShellProps {
  children: ReactNode;
  mainClassName?: string | undefined;
}

export function PublicShell({ children, mainClassName }: PublicShellProps) {
  return (
    <div className="bg-background text-foreground flex min-h-dvh flex-col">
      <SkipLink />
      <PublicHeader />
      <main
        className={`flex-1 ${mainClassName ?? ""}`}
        id="main-content"
        tabIndex={-1}
      >
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
