import type * as React from "react";

import { cn } from "@/lib/utils";

export interface BrandMarkProps extends Omit<
  React.ComponentPropsWithoutRef<"svg">,
  "children"
> {
  title?: string;
}

export function BrandMark({ className, title, ...props }: BrandMarkProps) {
  return (
    <svg
      aria-hidden={title ? undefined : true}
      aria-label={title}
      className={cn("size-10", className)}
      fill="none"
      role={title ? "img" : undefined}
      viewBox="0 0 48 48"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <rect fill="#101C2B" height="46" rx="13" width="46" x="1" y="1" />
      <rect height="45" rx="12.5" stroke="#31475F" width="45" x="1.5" y="1.5" />
      <path
        d="M14.25 10.75 37.1 34.1a3.15 3.15 0 0 1-4.5 4.42L9.85 15.08a3.15 3.15 0 0 1 4.4-4.33Z"
        fill="#67BCE9"
      />
      <path
        d="m33.84 9.73 4.43 4.43-24.1 24.11-4.44-4.43L33.84 9.73Z"
        fill="#EAF7FD"
      />
      <path
        d="m31.63 11.93 1.61 1.61M26.75 16.81l1.61 1.61M19.64 29.08l1.61 1.61M14.76 33.96l1.61 1.61"
        stroke="#101C2B"
        strokeLinecap="round"
        strokeWidth="1.45"
      />
      <circle cx="38.16" cy="9.84" fill="#EFBA62" r="2.6" />
    </svg>
  );
}
