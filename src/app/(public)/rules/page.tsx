import type { Metadata } from "next";
import { BookOpenText, CalendarClock, ShieldAlert } from "lucide-react";
import Link from "next/link";

import { PageContainer } from "@/components/layout";
import { Reveal, RevealGroup } from "@/components/motion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { RulesExplorer, rulesDocumentMeta } from "@/features/rules";
import { formatUtcDate } from "@/lib/formatters";

export const metadata: Metadata = {
  title: "Network Rules",
  description:
    "Review the current operating standards, conduct requirements, and account policies for AVL Network pilots.",
  alternates: { canonical: "/rules" },
};

export default function RulesPage() {
  return (
    <PageContainer>
      <PageHeader
        actions={
          <Button asChild variant="outline">
            <Link href="/support">Ask for clarification</Link>
          </Button>
        }
        description="The shared operating standard for pilot identity, flight preparation, network conduct, and responsible use of AVL services."
        eyebrow="Operations manual"
        title="Network rules"
      />

      <RevealGroup className="mt-8 grid gap-3 sm:grid-cols-3">
        <div className="border-border bg-card/45 flex items-center gap-3 rounded-xl border p-4">
          <BookOpenText aria-hidden="true" className="text-primary size-5" />
          <div>
            <p className="text-muted-foreground text-xs">Revision</p>
            <p className="mono-value text-foreground mt-0.5 text-sm font-semibold">
              {rulesDocumentMeta.revision}
            </p>
          </div>
        </div>
        <div className="border-border bg-card/45 flex items-center gap-3 rounded-xl border p-4">
          <CalendarClock aria-hidden="true" className="text-primary size-5" />
          <div>
            <p className="text-muted-foreground text-xs">Effective</p>
            <p className="text-foreground mt-0.5 text-sm font-semibold">
              {formatUtcDate(rulesDocumentMeta.effectiveAtUtc)}
            </p>
          </div>
        </div>
        <div className="border-border bg-card/45 flex items-center gap-3 rounded-xl border p-4">
          <ShieldAlert aria-hidden="true" className="text-warning size-5" />
          <div>
            <p className="text-muted-foreground text-xs">Policy status</p>
            <Badge className="mt-1" variant="warning">
              Current
            </Badge>
          </div>
        </div>
      </RevealGroup>

      <Reveal>
        <Alert className="mt-6" variant="warning">
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>Current operating rules</AlertTitle>
          <AlertDescription>
            These rules apply to current AVL Network operations. Material
            changes will be published with a new revision and effective date.
          </AlertDescription>
        </Alert>
      </Reveal>

      <Reveal>
        <div className="mt-8">
          <RulesExplorer />
        </div>
      </Reveal>
    </PageContainer>
  );
}
