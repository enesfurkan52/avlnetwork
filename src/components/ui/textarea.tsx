import type * as React from "react";

import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "control-surface text-foreground placeholder:text-muted-foreground/75 hover:border-primary/35 focus-visible:border-ring focus-visible:ring-ring/20 aria-invalid:border-destructive aria-invalid:ring-destructive/20 flex min-h-28 w-full resize-y rounded-md border px-3.5 py-3 text-sm leading-6 transition-[border-color,box-shadow,background-color] duration-[var(--avl-duration-fast)] outline-none focus-visible:bg-[var(--surface-quiet)] focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-2",
        className,
      )}
      data-slot="textarea"
      {...props}
    />
  );
}

export { Textarea };
