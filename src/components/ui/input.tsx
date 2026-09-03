import type * as React from "react";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "control-surface text-foreground file:text-foreground placeholder:text-muted-foreground/75 hover:border-primary/35 focus-visible:border-ring focus-visible:ring-ring/20 aria-invalid:border-destructive aria-invalid:ring-destructive/20 flex min-h-11 w-full rounded-md border px-3.5 py-2 text-sm transition-[border-color,box-shadow,background-color] duration-[var(--avl-duration-fast)] outline-none file:mr-3 file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:bg-[var(--surface-quiet)] focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-2",
        className,
      )}
      data-slot="input"
      type={type}
      {...props}
    />
  );
}

export { Input };
