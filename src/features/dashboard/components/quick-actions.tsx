import {
  ArrowRight,
  ChartNoAxesCombined,
  Download,
  FileClock,
  PlaneTakeoff,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { Card, CardContent } from "@/components/ui/card";
import { useMessageCopy } from "@/i18n/message-copy";

interface QuickAction {
  readonly description: string;
  readonly href: string;
  readonly icon: LucideIcon;
  readonly label: string;
}

const quickActions = [
  {
    description: "Prepare and submit your next operational route.",
    href: "/flight-plan",
    icon: PlaneTakeoff,
    label: "File flight plan",
  },
  {
    description: "Search completed, diverted, and filed sectors.",
    href: "/flight-history",
    icon: FileClock,
    label: "Review flight history",
  },
  {
    description: "Explore aircraft, airport, and monthly activity.",
    href: "/statistics",
    icon: ChartNoAxesCombined,
    label: "Open statistics",
  },
  {
    description:
      "Review the current Windows x64 AVLpilot and AVLxPilot release status.",
    href: "/downloads",
    icon: Download,
    label: "Pilot clients",
  },
] as const satisfies readonly QuickAction[];

export function QuickActions() {
  const copy = useMessageCopy();
  return (
    <section aria-labelledby="quick-actions-heading">
      <h2
        className="text-foreground text-lg font-semibold tracking-[-0.02em]"
        id="quick-actions-heading"
      >
        {copy("Quick actions")}
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {quickActions.map((action) => {
          const Icon = action.icon;

          return (
            <Link
              className="group focus-visible:ring-ring rounded-xl focus-visible:ring-2 focus-visible:outline-none"
              href={action.href}
              key={action.href}
            >
              <Card className="surface-interactive h-full">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <span className="border-primary/15 bg-primary/8 text-primary flex size-10 items-center justify-center rounded-lg border">
                      <Icon aria-hidden="true" className="size-5" />
                    </span>
                    <ArrowRight
                      aria-hidden="true"
                      className="text-muted-foreground group-hover:text-primary size-4 transition-transform group-hover:translate-x-0.5"
                    />
                  </div>
                  <h3 className="text-foreground mt-5 font-semibold">
                    {copy(action.label)}
                  </h3>
                  <p className="text-muted-foreground mt-2 text-sm leading-6">
                    {copy(action.description)}
                  </p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
