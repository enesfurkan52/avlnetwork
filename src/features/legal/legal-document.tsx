import {
  BookOpenText,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileText,
  MessageCircleQuestion,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";

import { PageContainer } from "@/components/layout";
import { Reveal, RevealGroup } from "@/components/motion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";

import type { LegalDocumentContent } from "./legal-content";

export function LegalDocument({
  document,
}: {
  document: LegalDocumentContent;
}) {
  const DocumentIcon = document.slug === "privacy" ? ShieldCheck : FileText;

  return (
    <PageContainer size="wide">
      <PageHeader
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={document.relatedHref}>
                <BookOpenText aria-hidden="true" />
                {document.relatedLabel}
              </Link>
            </Button>
            <Button asChild>
              <Link href="/support">
                <MessageCircleQuestion aria-hidden="true" />
                {document.supportLabel}
              </Link>
            </Button>
          </div>
        }
        description={document.description}
        eyebrow={document.eyebrow}
        title={document.title}
      />

      <RevealGroup className="mt-8 grid gap-3 sm:grid-cols-3">
        <div className="border-border bg-card/45 flex items-center gap-3 rounded-xl border p-4">
          <DocumentIcon aria-hidden="true" className="text-primary size-5" />
          <div>
            <p className="text-muted-foreground text-xs">
              {document.revisionLabel}
            </p>
            <p className="mono-value text-foreground mt-0.5 text-sm font-semibold">
              {document.revision}
            </p>
          </div>
        </div>
        <div className="border-border bg-card/45 flex items-center gap-3 rounded-xl border p-4">
          <CalendarClock aria-hidden="true" className="text-primary size-5" />
          <div>
            <p className="text-muted-foreground text-xs">
              {document.effectiveLabel}
            </p>
            <p className="text-foreground mt-0.5 text-sm font-semibold">
              {document.effectiveDate}
            </p>
          </div>
        </div>
        <div className="border-border bg-card/45 flex items-center gap-3 rounded-xl border p-4">
          <CheckCircle2 aria-hidden="true" className="text-success size-5" />
          <div>
            <p className="text-muted-foreground text-xs">
              {document.statusLabel}
            </p>
            <Badge className="mt-1" variant="success">
              {document.currentLabel}
            </Badge>
          </div>
        </div>
      </RevealGroup>

      <Reveal>
        <Alert className="mt-6" variant="info">
          <DocumentIcon aria-hidden="true" />
          <AlertTitle>{document.noticeTitle}</AlertTitle>
          <AlertDescription>{document.notice}</AlertDescription>
        </Alert>
      </Reveal>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(14rem,0.32fr)_minmax(0,1fr)]">
        <Reveal className="lg:sticky lg:top-24">
          <Card>
            <CardHeader>
              <CardTitle>{document.contentsLabel}</CardTitle>
            </CardHeader>
            <CardContent>
              <nav aria-label={document.contentsLabel}>
                <ol className="space-y-1.5">
                  {document.sections.map((section) => (
                    <li key={section.id}>
                      <a
                        className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring block rounded-md px-3 py-2 text-sm leading-5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                        href={`#${section.id}`}
                      >
                        {section.title}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            </CardContent>
          </Card>
        </Reveal>

        <div className="min-w-0 space-y-5">
          {document.sections.map((section) => (
            <Reveal key={section.id}>
              <article
                className="border-border bg-card/45 scroll-mt-24 rounded-xl border p-5 sm:p-7"
                id={section.id}
              >
                <h2 className="text-foreground text-xl leading-tight font-semibold tracking-[-0.025em] sm:text-2xl">
                  {section.title}
                </h2>

                {section.paragraphs?.map((paragraph) => (
                  <p
                    className="text-muted-foreground mt-4 text-sm leading-7 sm:text-[0.9375rem]"
                    key={paragraph}
                  >
                    {paragraph}
                  </p>
                ))}

                {section.details ? (
                  <dl className="mt-5 grid gap-3 md:grid-cols-2">
                    {section.details.map((detail) => (
                      <div
                        className="border-border-subtle bg-background/45 rounded-lg border p-4"
                        key={detail.title}
                      >
                        <dt className="text-foreground text-sm font-semibold">
                          {detail.title}
                        </dt>
                        <dd className="text-muted-foreground mt-2 text-sm leading-6">
                          {detail.body}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : null}

                {section.bullets ? (
                  <ul className="text-muted-foreground mt-5 space-y-3 text-sm leading-7 sm:text-[0.9375rem]">
                    {section.bullets.map((bullet) => (
                      <li className="flex gap-3" key={bullet}>
                        <span
                          aria-hidden="true"
                          className="bg-primary mt-[0.65rem] size-1.5 shrink-0 rounded-full"
                        />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            </Reveal>
          ))}

          <Reveal>
            <Card className="border-primary/20 bg-primary/5">
              <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div>
                  <p className="text-foreground font-semibold">
                    {document.supportLabel}
                  </p>
                  <p className="text-muted-foreground mt-1 text-sm">
                    AVL Network Support · aviation-lounge.com
                  </p>
                </div>
                <Button asChild variant="outline">
                  <Link href="/support">
                    {document.supportLabel}
                    <ExternalLink aria-hidden="true" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          </Reveal>
        </div>
      </div>
    </PageContainer>
  );
}
