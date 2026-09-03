import { CircleAlert, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import type * as React from "react";

import { cn } from "@/lib/utils";

import { Button } from "./button";

export interface ErrorStateProps extends Omit<
  React.ComponentPropsWithoutRef<"div">,
  "title"
> {
  description?: React.ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  title?: React.ReactNode;
}

function ErrorState({
  className,
  description,
  onRetry,
  retryLabel,
  title,
  ...props
}: ErrorStateProps) {
  const t = useTranslations("Common");
  const resolvedDescription = description ?? t("errorDescription");
  const resolvedRetryLabel = retryLabel ?? t("tryAgain");
  const resolvedTitle = title ?? t("errorTitle");
  return (
    <div
      className={cn(
        "border-destructive/25 flex min-h-52 flex-col items-center justify-center rounded-xl border bg-[color-mix(in_srgb,var(--surface-quiet)_92%,var(--destructive))] px-6 py-9 text-center shadow-[var(--shadow-inset)]",
        className,
      )}
      data-slot="error-state"
      role="alert"
      {...props}
    >
      <span className="border-destructive/25 bg-destructive/10 text-destructive mb-4 flex size-11 items-center justify-center rounded-full border">
        <CircleAlert aria-hidden="true" className="size-5" />
      </span>
      <h3 className="text-foreground text-base font-semibold">
        {resolvedTitle}
      </h3>
      <div className="text-muted-foreground mt-2 max-w-md text-sm leading-6">
        {resolvedDescription}
      </div>
      {onRetry ? (
        <Button className="mt-5" onClick={onRetry} variant="outline">
          <RotateCcw aria-hidden="true" />
          {resolvedRetryLabel}
        </Button>
      ) : null}
    </div>
  );
}

export { ErrorState };
