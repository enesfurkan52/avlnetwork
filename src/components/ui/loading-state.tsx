import { LoaderCircle } from "lucide-react";
import type * as React from "react";

import { cn } from "@/lib/utils";

import { Skeleton } from "./skeleton";

function LoadingSpinner({
  className,
  label = "Loading",
  ...props
}: React.ComponentProps<"span"> & { label?: string }) {
  return (
    <span
      className={cn(
        "text-muted-foreground inline-flex items-center gap-2 text-sm",
        className,
      )}
      {...props}
    >
      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
      <span>{label}</span>
    </span>
  );
}

function PageSkeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading page"
      className={cn("space-y-6", className)}
      role="status"
      {...props}
    >
      <div className="space-y-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-9 w-full max-w-sm" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="h-32 rounded-xl" key={index} />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  );
}

function TableSkeleton({
  className,
  rows = 5,
  ...props
}: React.ComponentProps<"div"> & { rows?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading table"
      className={cn("space-y-2", className)}
      role="status"
      {...props}
    >
      <Skeleton className="h-11 w-full" />
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton className="h-14 w-full" key={index} />
      ))}
    </div>
  );
}

export { LoadingSpinner, PageSkeleton, TableSkeleton };
