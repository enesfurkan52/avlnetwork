import type * as React from "react";

import { cn } from "@/lib/utils";

export interface PageContainerProps extends React.ComponentProps<"div"> {
  size?: "default" | "narrow" | "wide";
}

const containerSizes = {
  default: "max-w-7xl",
  narrow: "max-w-4xl",
  wide: "max-w-[96rem]",
} as const;

export function PageContainer({
  className,
  size = "default",
  ...props
}: PageContainerProps) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16",
        containerSizes[size],
        className,
      )}
      data-slot="page-container"
      {...props}
    />
  );
}
