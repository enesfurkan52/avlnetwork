import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "@/lib/utils";

const alertVariants = cva(
  "relative grid w-full grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 rounded-lg border p-4 text-sm shadow-[var(--shadow-inset)] [&>svg]:mt-0.5 [&>svg]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-border bg-[var(--surface-quiet)] text-card-foreground [&>svg]:text-primary",
        info: "border-info/25 bg-info/8 text-foreground [&>svg]:text-info",
        success:
          "border-success/25 bg-success/8 text-foreground [&>svg]:text-success",
        warning:
          "border-warning/25 bg-warning/8 text-foreground [&>svg]:text-warning",
        destructive:
          "border-destructive/25 bg-destructive/8 text-foreground [&>svg]:text-destructive",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      className={cn(alertVariants({ variant }), className)}
      data-slot="alert"
      role={variant === "destructive" ? "alert" : "status"}
      {...props}
    />
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<"h5">) {
  return (
    <h5
      className={cn("col-start-2 leading-5 font-semibold", className)}
      data-slot="alert-title"
      {...props}
    />
  );
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "text-muted-foreground col-start-2 text-sm leading-6 [&_p]:leading-relaxed",
        className,
      )}
      data-slot="alert-description"
      {...props}
    />
  );
}

export { Alert, AlertDescription, AlertTitle, alertVariants };
