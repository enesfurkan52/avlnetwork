import type * as React from "react";
import { Reveal } from "@/components/motion";
import { cn } from "@/lib/utils";
import { useMessageCopy } from "@/i18n/message-copy";

export interface PageHeaderProps extends Omit<
  React.ComponentPropsWithoutRef<"header">,
  "title"
> {
  actions?: React.ReactNode;
  description?: React.ReactNode;
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
}

function PageHeader({
  actions,
  className,
  description,
  eyebrow,
  title,
  ...props
}: PageHeaderProps) {
  const translate = useMessageCopy();
  const localize = (value: React.ReactNode) =>
    typeof value === "string" ? translate(value) : value;
  return (
    <Reveal amount={0.05}>
      <header
        className={cn(
          "border-border/70 flex flex-col justify-between gap-5 border-b pb-7 sm:flex-row sm:items-end sm:gap-8",
          className,
        )}
        data-slot="page-header"
        {...props}
      >
        <div className="max-w-3xl min-w-0">
          {eyebrow ? (
            <div className="text-primary mb-2 font-mono text-[0.6875rem] font-semibold tracking-[0.15em] uppercase">
              {localize(eyebrow)}
            </div>
          ) : null}
          <h1 className="text-foreground text-2xl leading-tight font-semibold tracking-[-0.035em] text-balance sm:text-3xl lg:text-[2rem]">
            {localize(title)}
          </h1>
          {description ? (
            <div className="text-muted-foreground mt-2.5 text-sm leading-6 text-pretty sm:text-base sm:leading-7">
              {localize(description)}
            </div>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        ) : null}
      </header>
    </Reveal>
  );
}

export { PageHeader };
