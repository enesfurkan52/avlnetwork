import { Inbox, type LucideIcon } from "lucide-react";
import type * as React from "react";

import { cn } from "@/lib/utils";

export interface EmptyStateProps extends Omit<
  React.ComponentPropsWithoutRef<"div">,
  "title"
> {
  action?: React.ReactNode;
  description: React.ReactNode;
  icon?: LucideIcon;
  title: React.ReactNode;
}

function EmptyState({
  action,
  className,
  description,
  icon: Icon = Inbox,
  title,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "surface-quiet flex min-h-52 flex-col items-center justify-center rounded-xl border border-dashed px-6 py-9 text-center",
        className,
      )}
      data-slot="empty-state"
      {...props}
    >
      <span className="border-primary/15 bg-primary/8 text-primary mb-4 flex size-11 items-center justify-center rounded-full border">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <h3 className="text-foreground text-base font-semibold">{title}</h3>
      <div className="text-muted-foreground mt-2 max-w-md text-sm leading-6">
        {description}
      </div>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export { EmptyState };
