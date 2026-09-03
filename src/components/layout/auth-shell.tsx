import { ArrowLeft, Globe2, Route, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Brand } from "@/components/brand";
import { Reveal } from "@/components/motion";
import { useMessageCopy } from "@/i18n/message-copy";

import { SkipLink } from "./skip-link";

export interface AuthShellProps {
  children: ReactNode;
  title: string;
  description: string;
  eyebrow?: string | undefined;
  asideTitle?: string | undefined;
  asideDescription?: string | undefined;
  wide?: boolean | undefined;
}

const networkPrinciples = [
  { icon: Route, label: "Structured flight operations" },
  { icon: Globe2, label: "A global pilot community" },
  { icon: ShieldCheck, label: "Privacy-conscious by design" },
] as const;

export function AuthShell({
  asideDescription = "Plan, connect, and review every flight from one calm, focused workspace.",
  asideTitle = "Your next sector starts here.",
  children,
  description,
  eyebrow = "Pilot access",
  title,
  wide = false,
}: AuthShellProps) {
  const l = useMessageCopy();
  return (
    <div className="bg-background text-foreground min-h-dvh">
      <SkipLink />
      <div className="grid min-h-dvh lg:grid-cols-[minmax(22rem,0.85fr)_minmax(32rem,1.15fr)]">
        <aside className="border-border bg-card relative hidden overflow-clip border-r lg:block">
          <div
            aria-hidden="true"
            className="absolute inset-0 [background-image:linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [mask-image:linear-gradient(to_bottom,black,transparent_85%)] [background-size:48px_48px] opacity-20"
          />
          <div
            aria-hidden="true"
            className="bg-primary/10 absolute -top-40 -left-40 size-[32rem] rounded-full blur-3xl"
          />

          <div className="sticky top-0 z-10 flex h-dvh flex-col justify-between gap-6 overflow-y-auto p-10 xl:p-14">
            <Reveal amount={0.01} distance={-10} duration={0.46}>
              <Link
                aria-label="AVL Network home"
                className="focus-visible:ring-ring inline-flex w-fit rounded-md focus-visible:ring-2 focus-visible:outline-none"
                href="/"
              >
                <Brand href={null} imageLoading="eager" />
              </Link>
            </Reveal>

            <Reveal amount={0.05} className="max-w-lg py-6 xl:py-8">
              <div data-testid="auth-aside-content">
                <p className="text-primary font-mono text-xs font-semibold tracking-[0.18em] uppercase">
                  AVL / Network operations
                </p>
                <h1 className="mt-5 text-4xl leading-tight font-semibold tracking-tight xl:text-5xl">
                  {l(asideTitle)}
                </h1>
                <p className="text-muted-foreground mt-5 max-w-md text-base leading-7">
                  {l(asideDescription)}
                </p>

                <ul className="mt-8 space-y-3 xl:mt-10 xl:space-y-4">
                  {networkPrinciples.map(({ icon: Icon, label }) => (
                    <li className="flex items-center gap-3 text-sm" key={label}>
                      <span className="border-border bg-background/70 text-primary flex size-9 items-center justify-center rounded-lg border">
                        <Icon aria-hidden="true" className="size-4" />
                      </span>
                      {l(label)}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>

            <Reveal amount={0.01} delay={0.12} duration={0.46}>
              <p className="text-muted-foreground text-xs">
                {l("Fly together. Operate professionally.")}
              </p>
            </Reveal>
          </div>
        </aside>

        <section className="flex min-h-dvh flex-col">
          <header className="border-border flex h-18 items-center justify-between border-b px-4 sm:px-6 lg:border-b-0 lg:px-10">
            <Link
              aria-label="AVL Network home"
              className="focus-visible:ring-ring rounded-md focus-visible:ring-2 focus-visible:outline-none lg:hidden"
              href="/"
            >
              <Brand href={null} imageLoading="eager" />
            </Link>
            <div className="ml-auto flex items-center gap-1">
              <Link
                className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                href="/"
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
                {l("Back to network")}
              </Link>
            </div>
          </header>

          <main
            className="flex flex-1 items-start justify-center px-4 py-10 sm:px-6 sm:py-14 lg:items-center lg:px-10"
            id="main-content"
            tabIndex={-1}
          >
            <div className={wide ? "w-full max-w-2xl" : "w-full max-w-md"}>
              <Reveal amount={0.01}>
                <p className="text-primary text-xs font-semibold tracking-[0.16em] uppercase">
                  {l(eyebrow)}
                </p>
                <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                  {l(title)}
                </h2>
                <p className="text-muted-foreground mt-3 leading-7">
                  {l(description)}
                </p>
              </Reveal>
              <Reveal amount={0.01} delay={0.08}>
                <div className="mt-8">{children}</div>
              </Reveal>
            </div>
          </main>
        </section>
      </div>
    </div>
  );
}
