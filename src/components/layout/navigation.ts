import {
  ChartNoAxesCombined,
  FileClock,
  House,
  LayoutDashboard,
  BookOpen,
  CircleHelp,
  LockKeyhole,
  Radar,
  Scale,
  Send,
  Settings,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { stripLocalePrefix } from "@/i18n/config";

export interface NavigationItem {
  href: string;
  label: string;
  labelKey: string;
  description?: string;
  descriptionKey?: string;
  icon: LucideIcon;
  exact?: boolean;
}

export interface NavigationGroup {
  label: string;
  labelKey: string;
  items: readonly NavigationItem[];
}

export const publicNavigation = [
  {
    href: "/#platform",
    label: "Platform",
    labelKey: "platform",
    description: "Planning, pilot clients, radar, and records",
    descriptionKey: "platformDescription",
    icon: CircleHelp,
  },
  {
    href: "/#why-avl",
    label: "Why AVL",
    labelKey: "whyAvl",
    description: "A focused operating workflow",
    descriptionKey: "whyAvlDescription",
    icon: CircleHelp,
  },
  {
    href: "/security",
    label: "Security",
    labelKey: "security",
    description: "How accounts and services are protected",
    descriptionKey: "securityDescription",
    icon: LockKeyhole,
  },
  {
    href: "/privacy",
    label: "Privacy",
    labelKey: "privacy",
    description: "How personal data is collected, used, and protected",
    descriptionKey: "privacyDescription",
    icon: ShieldCheck,
  },
  {
    href: "/terms",
    label: "Terms",
    labelKey: "terms",
    description: "The terms that apply to accounts and network use",
    descriptionKey: "termsDescription",
    icon: Scale,
  },
  {
    href: "/docs",
    label: "Docs",
    labelKey: "docs",
    description: "Current platform and pilot client guidance",
    descriptionKey: "docsDescription",
    icon: BookOpen,
  },
  {
    href: "/radar",
    label: "Radar",
    labelKey: "radar",
    description: "Live AVL aircraft and controller context",
    descriptionKey: "radarDescription",
    icon: Radar,
  },
] as const satisfies readonly NavigationItem[];

export const networkNavigationItem = {
  href: "/",
  label: "Home",
  labelKey: "home",
  icon: House,
  exact: true,
} as const satisfies NavigationItem;

export const portalNavigation = [
  {
    label: "Operations",
    labelKey: "operations",
    items: [
      networkNavigationItem,
      {
        href: "/dashboard",
        label: "Overview",
        labelKey: "overview",
        icon: LayoutDashboard,
        exact: true,
      },
      {
        href: "/flight-plan",
        label: "Flight plan",
        labelKey: "flightPlan",
        icon: Send,
      },
      {
        href: "/flight-history",
        label: "Flight history",
        labelKey: "flightHistory",
        icon: FileClock,
      },
      {
        href: "/statistics",
        label: "Statistics",
        labelKey: "statistics",
        icon: ChartNoAxesCombined,
      },
      {
        href: "/radar",
        label: "Live radar",
        labelKey: "liveRadar",
        icon: Radar,
      },
    ],
  },
  {
    label: "Account",
    labelKey: "account",
    items: [
      {
        href: "/profile",
        label: "Pilot profile",
        labelKey: "pilotProfile",
        icon: UserRound,
      },
      {
        href: "/settings",
        label: "Settings",
        labelKey: "settings",
        icon: Settings,
      },
    ],
  },
  {
    label: "Legal",
    labelKey: "legal",
    items: [
      {
        href: "/privacy",
        label: "Privacy policy",
        labelKey: "privacyPolicy",
        icon: ShieldCheck,
      },
      {
        href: "/terms",
        label: "Terms of use",
        labelKey: "termsOfUse",
        icon: Scale,
      },
    ],
  },
] as const satisfies readonly NavigationGroup[];

export function isNavigationItemActive(
  pathname: string,
  item: Pick<NavigationItem, "href" | "exact">,
) {
  const normalizedPathname = stripLocalePrefix(pathname);
  if (item.exact) {
    return normalizedPathname === item.href;
  }

  return (
    normalizedPathname === item.href ||
    normalizedPathname.startsWith(`${item.href}/`)
  );
}
