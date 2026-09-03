import type * as React from "react";

import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "motion-reduce:bg-muted rounded-md bg-[linear-gradient(100deg,var(--muted)_25%,color-mix(in_srgb,var(--muted)_82%,white)_38%,var(--muted)_52%)] bg-[length:220%_100%] shadow-[var(--shadow-inset)] motion-safe:animate-[skeleton-shimmer_1.8s_ease-in-out_infinite]",
        className,
      )}
      data-slot="skeleton"
      {...props}
    />
  );
}

export { Skeleton };
