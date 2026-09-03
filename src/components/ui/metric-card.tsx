import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  type LucideIcon,
} from "lucide-react";
import type * as React from "react";

import { cn } from "@/lib/utils";

import { Card, CardContent } from "./card";

export interface MetricCardProps extends Omit<
  React.ComponentPropsWithoutRef<typeof Card>,
  "children"
> {
  detail?: React.ReactNode;
  icon?: LucideIcon;
  label: React.ReactNode;
  trend?: {
    direction: "down" | "neutral" | "up";
    label: string;
  };
  value: React.ReactNode;
}

function MetricCard({
  className,
  detail,
  icon: Icon,
  label,
  trend,
  value,
  ...props
}: MetricCardProps) {
  const TrendIcon =
    trend?.direction === "up"
      ? ArrowUpRight
      : trend?.direction === "down"
        ? ArrowDownRight
        : ArrowRight;

  return (
    <Card
      className={cn("overflow-hidden", className)}
      data-slot="metric-card"
      {...props}
    >
      <CardContent className="p-5 sm:p-5">
        <div className="flex items-start justify-between gap-4">
          <p className="text-muted-foreground text-sm font-medium">{label}</p>
          {Icon ? (
            <span className="border-primary/15 bg-primary/8 text-primary flex size-9 items-center justify-center rounded-lg border">
              <Icon aria-hidden="true" className="size-4" />
            </span>
          ) : null}
        </div>
        <p className="mono-value text-foreground mt-4 text-2xl font-semibold tracking-[-0.03em]">
          {value}
        </p>
        {trend || detail ? (
          <div className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {trend ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 font-medium",
                  trend.direction === "up" && "text-success",
                  trend.direction === "down" && "text-warning",
                )}
              >
                <TrendIcon aria-hidden="true" className="size-3.5" />
                {trend.label}
              </span>
            ) : null}
            {detail ? <span>{detail}</span> : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export { MetricCard };
