import {
  CalendarClock,
  CircleCheck,
  CircleDot,
  CircleMinus,
  CircleX,
  Clock3,
  FileClock,
  Route,
  Send,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import { Badge, type BadgeProps } from "./badge";

type StatusConfig = {
  icon: LucideIcon;
  label: string;
  variant: NonNullable<BadgeProps["variant"]>;
};

const fallbackStatus: StatusConfig = {
  icon: CircleDot,
  label: "Unknown",
  variant: "outline",
};

const statusConfig: Record<string, StatusConfig> = {
  active: { icon: CircleCheck, label: "Active", variant: "success" },
  cancelled: { icon: CircleX, label: "Cancelled", variant: "destructive" },
  completed: { icon: CircleCheck, label: "Completed", variant: "success" },
  diverted: { icon: Route, label: "Diverted", variant: "warning" },
  draft: { icon: FileClock, label: "Draft", variant: "outline" },
  filed: { icon: Send, label: "Filed", variant: "info" },
  inactive: { icon: CircleMinus, label: "Inactive", variant: "outline" },
  maintenance: { icon: Wrench, label: "Maintenance", variant: "warning" },
  pending: { icon: Clock3, label: "Pending", variant: "warning" },
  resolved: { icon: CircleCheck, label: "Resolved", variant: "success" },
  scheduled: { icon: CalendarClock, label: "Scheduled", variant: "info" },
};

export interface StatusBadgeProps extends Omit<
  BadgeProps,
  "children" | "variant"
> {
  label?: string;
  status: string;
}

function StatusBadge({ label, status, ...props }: StatusBadgeProps) {
  const normalizedStatus = status
    .trim()
    .toLocaleLowerCase()
    .replaceAll("_", "-");
  const config = statusConfig[normalizedStatus] ?? fallbackStatus;
  const Icon = config.icon;

  return (
    <Badge variant={config.variant} {...props}>
      <Icon aria-hidden="true" />
      <span>{label ?? config.label}</span>
    </Badge>
  );
}

export { StatusBadge };
