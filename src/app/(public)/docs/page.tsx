import type { Metadata } from "next";
import Link from "next/link";

import { PageContainer } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = {
  title: "Documentation",
  description:
    "Current guidance for AVL Network accounts, flight plans, AVLpilot, AVLxPilot, radar, and completed-flight records.",
  alternates: { canonical: "/docs" },
};

const sections = [
  [
    "Account and Pilot ID",
    "Registration creates an active pilot account and assigns a persistent AVL Pilot ID. Use that identity on the website and when signing in to AVLpilot or AVLxPilot.",
  ],
  [
    "Flight planning",
    "Create a draft manually or import the latest SimBrief plan, review the operational fields, accept the current network rules, and file one active plan.",
  ],
  [
    "Pilot client connection",
    "AVLpilot and AVLxPilot sign in with Pilot ID, email, password, client version, and installation instance ID. A supported client can connect only when an eligible filed plan exists.",
  ],
  [
    "Live radar",
    "The radar displays active AVL realtime aircraft and VATSIM controller context. Weather layers depend on the configured weather provider.",
  ],
  [
    "Completion and records",
    "A completed plan persists its route, timings, distance, and duration. Those records drive history, statistics, and achievements.",
  ],
] as const;

export default function DocsPage() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Documentation"
        title="How AVL Network works today"
        description="Verified behavior for the current production platform and pilot client protocol v1."
      />
      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {sections.map(([title, body]) => (
          <Card key={title}>
            <CardContent className="p-6">
              <h2 className="text-xl font-semibold">{title}</h2>
              <p className="text-muted-foreground mt-3 text-sm leading-7">
                {body}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="mt-10 flex gap-3">
        <Button asChild>
          <Link href="/flight-plan" prefetch={false}>
            Open flight planning
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/support">Get support</Link>
        </Button>
      </div>
    </PageContainer>
  );
}
