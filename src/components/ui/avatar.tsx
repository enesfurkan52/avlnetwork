"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

function Avatar({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "border-border bg-muted relative flex size-10 shrink-0 overflow-hidden rounded-full border",
        className,
      )}
      data-slot="avatar"
      {...props}
    />
  );
}

export interface AvatarImageProps extends React.ComponentPropsWithoutRef<"img"> {
  alt: string;
}

function AvatarImage({ alt, className, onError, ...props }: AvatarImageProps) {
  const [hasError, setHasError] = React.useState(false);

  if (hasError) return null;

  return (
    // User-selected avatar URLs can be remote, so a plain img is intentional here.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={alt}
      className={cn("absolute inset-0 z-10 size-full object-cover", className)}
      data-slot="avatar-image"
      onError={(event) => {
        setHasError(true);
        onError?.(event);
      }}
      {...props}
    />
  );
}

function AvatarFallback({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "bg-secondary text-secondary-foreground flex size-full items-center justify-center text-xs font-semibold",
        className,
      )}
      data-slot="avatar-fallback"
      {...props}
    />
  );
}

export { Avatar, AvatarFallback, AvatarImage };
