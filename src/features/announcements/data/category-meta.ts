import type { BadgeProps } from "@/components/ui/badge";
import {
  AnnouncementCategory,
  type AnnouncementCategory as AnnouncementCategoryValue,
} from "@/contracts";

export interface AnnouncementCategoryMeta {
  readonly label: string;
  readonly shortLabel: string;
  readonly variant: NonNullable<BadgeProps["variant"]>;
}

export const announcementCategoryMeta = {
  [AnnouncementCategory.Network]: {
    label: "Network update",
    shortLabel: "Network",
    variant: "info",
  },
  [AnnouncementCategory.Client]: {
    label: "AVLpilot",
    shortLabel: "Client",
    variant: "default",
  },
  [AnnouncementCategory.Operations]: {
    label: "Flight operations",
    shortLabel: "Operations",
    variant: "success",
  },
  [AnnouncementCategory.Maintenance]: {
    label: "Maintenance",
    shortLabel: "Maintenance",
    variant: "warning",
  },
  [AnnouncementCategory.Community]: {
    label: "Community dispatch",
    shortLabel: "Community",
    variant: "secondary",
  },
} as const satisfies Record<
  AnnouncementCategoryValue,
  AnnouncementCategoryMeta
>;

export const announcementCategoryFilters = [
  AnnouncementCategory.Network,
  AnnouncementCategory.Client,
  AnnouncementCategory.Operations,
  AnnouncementCategory.Maintenance,
  AnnouncementCategory.Community,
] as const satisfies readonly AnnouncementCategoryValue[];
