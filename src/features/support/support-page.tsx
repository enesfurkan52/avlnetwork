"use client";

import { BookOpenCheck, Bug, MessageSquareText } from "lucide-react";
import * as React from "react";

import { PageContainer } from "@/components/layout";
import { Reveal, RevealGroup } from "@/components/motion";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { ContactSupportForm } from "./contact-support-form";
import { FaqCenter } from "./faq-center";
import { RecentTickets } from "./recent-tickets";
import { ReportIssueForm } from "./report-issue-form";

const helpPaths = [
  {
    description: "Search concise guidance before creating a request.",
    href: "#frequently-asked-questions",
    icon: BookOpenCheck,
    label: "Browse help articles",
    form: null,
  },
  {
    description: "Ask an account, policy, or operations question.",
    href: "#contact-support",
    icon: MessageSquareText,
    label: "Contact support",
    form: "contact",
  },
  {
    description: "Capture a reproducible product or client problem.",
    href: "#contact-support",
    icon: Bug,
    label: "Report an issue",
    form: "issue",
  },
] as const;

export function SupportPage() {
  const [activeForm, setActiveForm] = React.useState<"contact" | "issue">(
    "contact",
  );

  return (
    <PageContainer className="space-y-12 sm:space-y-14">
      <PageHeader
        description="Find operational guidance, ask a question, or send a detailed issue report to the AVL Network team."
        eyebrow="Support"
        title="How can we help?"
      />

      <RevealGroup className="grid gap-4 md:grid-cols-3">
        {helpPaths.map((item) => {
          const Icon = item.icon;
          return (
            <a
              className="group focus-visible:ring-ring focus-visible:ring-offset-background rounded-xl focus-visible:ring-2 focus-visible:ring-offset-4 focus-visible:outline-none"
              href={item.href}
              key={item.label}
              onClick={() => {
                if (item.form) setActiveForm(item.form);
              }}
            >
              <Card className="surface-interactive h-full">
                <CardContent className="p-5 sm:p-6">
                  <span className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-lg">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <h2 className="text-foreground mt-5 text-base font-semibold">
                    {item.label}
                  </h2>
                  <p className="text-muted-foreground mt-2 text-sm leading-6">
                    {item.description}
                  </p>
                </CardContent>
              </Card>
            </a>
          );
        })}
      </RevealGroup>

      <Reveal>
        <FaqCenter />
      </Reveal>

      <Reveal>
        <section
          aria-labelledby="contact-heading"
          className="scroll-mt-24"
          id="contact-support"
        >
          <div className="max-w-2xl">
            <Badge variant="info">Request assistance</Badge>
            <h2
              className="text-foreground mt-4 text-2xl font-semibold tracking-[-0.03em]"
              id="contact-heading"
            >
              Contact and issue reporting
            </h2>
            <p className="text-muted-foreground mt-2 text-sm leading-6">
              Choose the form that best matches what you need to communicate.
            </p>
          </div>

          <Tabs
            className="mt-6"
            onValueChange={(value) => {
              if (value === "contact" || value === "issue") {
                setActiveForm(value);
              }
            }}
            value={activeForm}
          >
            <TabsList aria-label="Choose a support form">
              <TabsTrigger value="contact">
                <MessageSquareText aria-hidden="true" />
                Contact support
              </TabsTrigger>
              <TabsTrigger value="issue">
                <Bug aria-hidden="true" />
                Report issue
              </TabsTrigger>
            </TabsList>
            <TabsContent value="contact">
              <ContactSupportForm />
            </TabsContent>
            <TabsContent value="issue">
              <ReportIssueForm />
            </TabsContent>
          </Tabs>
        </section>
      </Reveal>

      <Reveal>
        <RecentTickets />
      </Reveal>
    </PageContainer>
  );
}
