import Image from "next/image";
import Link from "next/link";
import type * as React from "react";

import { cn } from "@/lib/utils";

const sizes = {
  sm: { frame: "h-8 w-18", tagline: "text-[0.625rem]" },
  md: { frame: "h-10 w-[5.625rem]", tagline: "text-[0.6875rem]" },
  lg: { frame: "h-12 w-27", tagline: "text-xs" },
} as const;

export interface BrandProps extends React.ComponentPropsWithoutRef<"div"> {
  href?: string | null;
  imageLoading?: "eager" | "lazy";
  showTagline?: boolean;
  size?: keyof typeof sizes;
}

export function Brand({
  className,
  href = "/",
  imageLoading = "lazy",
  showTagline = false,
  size = "md",
  ...props
}: BrandProps) {
  const content = (
    <span className="inline-flex min-w-0 flex-col items-start leading-none">
      <span
        className={cn(
          "relative block shrink-0 overflow-hidden",
          sizes[size].frame,
        )}
      >
        <Image
          alt="AVL Network"
          className="absolute top-[59.2%] left-1/2 h-auto w-[134.1%] max-w-none -translate-x-1/2 -translate-y-1/2"
          height={1024}
          loading={imageLoading}
          src="/images/avl-network-logo.png"
          width={1536}
        />
      </span>
      {showTagline ? (
        <span
          className={cn(
            "text-muted-foreground mt-1 block truncate font-medium tracking-[0.04em]",
            sizes[size].tagline,
          )}
        >
          Fly together. Operate professionally.
        </span>
      ) : null}
    </span>
  );

  const rootClassName = cn(
    "inline-flex min-w-0 items-center rounded-lg",
    href &&
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background",
    className,
  );

  if (href) {
    return (
      <Link aria-label="AVL Network home" className={rootClassName} href={href}>
        {content}
      </Link>
    );
  }

  return (
    <div className={rootClassName} {...props}>
      {content}
    </div>
  );
}
