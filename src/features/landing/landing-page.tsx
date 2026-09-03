import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FileCheck2,
  LockKeyhole,
  Plane,
  RadioTower,
  Route,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import heroImage from "@/assets/landing/a350-network-hero.jpg";
import storyPoster from "@/assets/landing/a350-network-story.webp";
import { Reveal, RevealGroup } from "@/components/motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type {
  AnnouncementDto,
  FaqDto,
  NetworkStatisticsDto,
} from "@/contracts";
import { formatUtcDate } from "@/lib/formatters";
import { useMessageCopy } from "@/i18n/message-copy";
import { CinematicLandingEffects } from "./components/cinematic-landing-effects";
import { CinematicMedia } from "./components/cinematic-media";
import { LandingPrimaryActions } from "./components/landing-primary-actions";
import { NetworkRouteVisual } from "./components/network-route-visual";

const workflow = [
  [
    "01",
    "Plan",
    "Build or import a detailed flight plan and keep it attached to your pilot record.",
  ],
  [
    "02",
    "Connect",
    "Use AVLpilot or AVLxPilot to authenticate the simulator and join the live AVL traffic service.",
  ],
  [
    "03",
    "Fly",
    "Operate alongside live AVL aircraft with current controller context on the radar.",
  ],
  [
    "04",
    "Review",
    "Complete the sector and review route, time, distance, history, and statistics.",
  ],
] as const;

const capabilities = [
  [
    FileCheck2,
    "SimBrief and structured planning",
    "Import the latest SimBrief plan or build a persistent draft with operational detail.",
  ],
  [
    RadioTower,
    "Live AVL traffic",
    "Connect through AVLpilot or AVLxPilot and see active network aircraft on the live radar.",
  ],
  [
    Route,
    "Persistent flight history",
    "Keep completed sectors, routes, timings, distances, and outcomes tied to one pilot account.",
  ],
  [
    Sparkles,
    "Automatic model matching",
    "AVLpilot and AVLxPilot carry the aircraft identity used by the realtime protocol.",
  ],
  [
    BarChart3,
    "Pilot statistics",
    "Turn completed flight records into activity, hours, distance, and route insights.",
  ],
  [
    Plane,
    "One Pilot ID",
    "Use a consistent AVL identity across the website, both pilot clients, and network sessions.",
  ],
] as const;

const whyCards = [
  [
    ShieldCheck,
    "Operational clarity",
    "Status, policy, and account state use direct language so pilots understand what the system is doing.",
  ],
  [
    RadioTower,
    "A connected network",
    "Website, AVLpilot, AVLxPilot, PostgreSQL, Redis, and realtime services work as one operational path.",
  ],
  [
    BarChart3,
    "Records that add up",
    "Completed plans drive real history, statistics, and achievements rather than fabricated activity.",
  ],
] as const;

function Hero() {
  const l = useMessageCopy();
  return (
    <section
      className="cinematic-hero relative isolate min-h-svh overflow-hidden"
      data-cinematic-hero
    >
      <div className="cinematic-hero-image-stage">
        <Image
          alt="Qatar Airways Airbus A350 on the apron at night"
          className="cinematic-hero-image object-cover object-center"
          fill
          placeholder="blur"
          preload
          quality={90}
          sizes="100vw"
          src={heroImage}
        />
      </div>
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(3,8,16,.97)_0%,rgba(3,8,16,.86)_38%,rgba(3,8,16,.3)_72%,rgba(3,8,16,.16)_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(3,8,16,.78)_0%,transparent_55%)]" />
      <NetworkRouteVisual />
      <div className="relative mx-auto flex min-h-svh max-w-7xl items-center px-4 py-20 sm:px-6 lg:px-8">
        <div className="cinematic-hero-copy max-w-3xl">
          <p className="text-primary text-xs font-semibold tracking-[.2em] uppercase">
            AVIATION LOUNGE · AVL NETWORK
          </p>
          <h1 className="cinematic-hero-title hero-title-reveal mt-5 text-5xl leading-[1.02] font-semibold tracking-[-.055em] text-balance sm:text-6xl lg:text-7xl">
            {l("A flight network is taking shape.")}
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-slate-200 sm:text-xl">
            {l(
              "Plan with precision. Connect through AVLpilot or AVLxPilot. Fly alongside a growing community built for serious simulation.",
            )}
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <LandingPrimaryActions />
          </div>
        </div>
      </div>
    </section>
  );
}

function CinematicStory() {
  const l = useMessageCopy();

  return (
    <section
      className="cinematic-story border-border border-y"
      data-cinematic-story
    >
      <div className="cinematic-story-stage">
        <CinematicMedia poster={storyPoster} />
        <div className="cinematic-story-shade" aria-hidden="true" />
        <div className="cinematic-story-route" aria-hidden="true">
          <span className="cinematic-story-route-line" />
          <Plane className="cinematic-story-aircraft" />
        </div>

        <div className="cinematic-story-content">
          <div className="cinematic-story-intro">
            <p className="text-primary text-xs font-semibold tracking-[.2em] uppercase">
              {l("The operating loop")}
            </p>
            <h2 className="mt-4 max-w-3xl text-4xl font-semibold tracking-[-.055em] text-balance sm:text-6xl lg:text-7xl">
              {l("Plan. Connect. Fly. Review.")}
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-7 text-slate-200 sm:text-lg">
              {l(
                "Each stage uses the same authenticated account and the same persisted flight record.",
              )}
            </p>
          </div>

          <ol className="cinematic-story-chapters">
            {workflow.map(([number, title, description]) => (
              <li
                className="cinematic-story-chapter"
                data-story-chapter
                key={number}
              >
                <span className="mono-value text-primary text-xs tracking-[.18em]">
                  AVL / {number}
                </span>
                <h3 className="mt-4 text-4xl font-semibold tracking-[-.045em] sm:text-6xl">
                  {l(title)}
                </h3>
                <p className="mt-4 max-w-xl text-sm leading-7 text-slate-200 sm:text-lg">
                  {l(description)}
                </p>
              </li>
            ))}
          </ol>

          <div className="cinematic-story-progress" aria-hidden="true">
            <span />
          </div>
        </div>
      </div>
    </section>
  );
}

function Stats({ statistics }: { statistics: NetworkStatisticsDto }) {
  const l = useMessageCopy();
  const values = [
    [statistics.registeredPilots, "Registered pilots"],
    [statistics.flightsCompleted, "Completed flights"],
    [statistics.flightHours, "Recorded hours"],
    [statistics.distanceNm, "Nautical miles"],
  ] as const;
  return (
    <section
      aria-label="Current network statistics"
      className="border-border bg-card/50 border-b"
    >
      <dl className="mx-auto grid max-w-7xl grid-cols-2 gap-px px-4 py-3 sm:px-6 lg:grid-cols-4 lg:px-8">
        {values.map(([value, label]) => (
          <div className="px-3 py-6 sm:px-6" key={label}>
            <dd className="mono-value text-2xl font-semibold sm:text-3xl">
              {value.toLocaleString("en-US")}
            </dd>
            <dt className="text-muted-foreground mt-2 text-xs tracking-wide uppercase">
              {l(label)}
            </dt>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Intro({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  const l = useMessageCopy();
  return (
    <div className="max-w-3xl">
      <p className="text-primary text-xs font-semibold tracking-[.16em] uppercase">
        {l(eyebrow)}
      </p>
      <h2 className="mt-4 text-3xl font-semibold tracking-[-.04em] text-balance sm:text-5xl">
        {l(title)}
      </h2>
      <p className="text-muted-foreground mt-5 text-base leading-8 sm:text-lg">
        {l(description)}
      </p>
    </div>
  );
}

function FaqBlocks({ faq }: { faq: FaqDto }) {
  return (
    <>
      {faq.content
        .flatMap((block) => block.paragraphs)
        .map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
    </>
  );
}

export function LandingPage({
  networkStatistics,
  announcements,
  faqs,
}: {
  networkStatistics: NetworkStatisticsDto;
  announcements: readonly AnnouncementDto[];
  faqs: readonly FaqDto[];
}) {
  const l = useMessageCopy();
  return (
    <div className="cinematic-landing" data-cinematic-root>
      <CinematicLandingEffects />
      <Hero />
      <Stats statistics={networkStatistics} />
      <CinematicStory />

      <section
        className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8"
        id="why-avl"
      >
        <Reveal>
          <Intro
            eyebrow="Why AVL"
            title="Serious tools without unnecessary theatre."
            description="AVL Network keeps the workflow clear: accurate planning, an authenticated simulator connection, visible network activity, and records you can return to after every sector."
          />
        </Reveal>
        <RevealGroup className="mt-12 grid gap-4 md:grid-cols-3">
          {whyCards.map(([Icon, title, description]) => (
            <Card className="surface-interactive" key={String(title)}>
              <CardContent className="p-6">
                <Icon className="text-primary size-6" aria-hidden="true" />
                <h3 className="mt-6 text-xl font-semibold">
                  {l(String(title))}
                </h3>
                <p className="text-muted-foreground mt-3 text-sm leading-6">
                  {l(String(description))}
                </p>
              </CardContent>
            </Card>
          ))}
        </RevealGroup>
      </section>

      <section
        className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8"
        id="platform"
      >
        <Reveal>
          <Intro
            eyebrow="Working platform"
            title="The useful parts are already connected."
            description="These capabilities are backed by the current application, database, and realtime services."
          />
        </Reveal>
        <RevealGroup className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {capabilities.map(([Icon, title, description]) => (
            <Card className="surface-interactive" key={title}>
              <CardContent className="p-6">
                <span className="border-border bg-secondary text-primary inline-flex size-11 items-center justify-center rounded-xl border">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <h3 className="mt-6 text-lg font-semibold">{l(title)}</h3>
                <p className="text-muted-foreground mt-3 text-sm leading-6">
                  {l(description)}
                </p>
              </CardContent>
            </Card>
          ))}
        </RevealGroup>
      </section>

      <section className="border-border bg-card/35 border-y">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 py-24 sm:px-6 lg:grid-cols-2 lg:px-8">
          <Reveal>
            <Badge variant="info">
              <RadioTower aria-hidden="true" />
              AVLpilot + AVLxPilot
            </Badge>
            <h2 className="mt-6 text-3xl font-semibold tracking-[-.04em] sm:text-5xl">
              {l("The bridge from simulator to network.")}
            </h2>
            <p className="text-muted-foreground mt-5 text-lg leading-8">
              {l(
                "AVLpilot and AVLxPilot authenticate with your Pilot ID, read the filed plan, connect supported simulators to realtime protocol v1, and record the network session.",
              )}
            </p>
            <Button asChild className="mt-8" size="lg">
              <Link href="/downloads">
                {l("Pilot client releases")}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </Reveal>
          <Reveal>
            <div className="aviation-grid border-border rounded-2xl border p-7">
              {[
                "Secure Pilot ID and account authentication",
                "Filed-plan eligibility checks",
                "Live position updates over WSS",
                "Automatic aircraft identity and model-matching data",
                "Graceful disconnect and persistent session record",
              ].map((item) => (
                <div
                  className="border-border flex gap-3 border-b py-4 last:border-0"
                  key={item}
                >
                  <CheckCircle2
                    className="text-success mt-0.5 size-5"
                    aria-hidden="true"
                  />
                  <span>{l(item)}</span>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-12 px-4 py-24 sm:px-6 lg:grid-cols-[.8fr_1.2fr] lg:px-8">
        <Reveal>
          <LockKeyhole className="text-primary size-8" aria-hidden="true" />
          <h2 className="mt-6 text-3xl font-semibold tracking-[-.04em]">
            {l("Security is part of the operating model.")}
          </h2>
          <p className="text-muted-foreground mt-4 leading-7">
            {l(
              "Short-lived access tokens, rotated refresh tokens, Argon2id password hashing, database-backed authorization, origin checks, rate limits, and audit records protect the existing workflows.",
            )}
          </p>
          <Button asChild className="mt-7" variant="outline">
            <Link href="/security">{l("Read security overview")}</Link>
          </Button>
        </Reveal>
        <RevealGroup className="grid gap-4 sm:grid-cols-2">
          {[
            "HttpOnly session cookies",
            "Database role checks",
            "Private PostgreSQL and Redis",
            "HTTPS and WSS at the edge",
          ].map((item) => (
            <Card key={item}>
              <CardContent className="p-5">
                <ShieldCheck
                  className="text-primary size-5"
                  aria-hidden="true"
                />
                <p className="mt-4 font-semibold">{l(item)}</p>
              </CardContent>
            </Card>
          ))}
        </RevealGroup>
      </section>

      <section className="border-border bg-card/35 border-y">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <Reveal>
            <Intro
              eyebrow="Simulator support"
              title="Microsoft Flight Simulator and X-Plane, connected."
              description="AVLpilot supports Microsoft Flight Simulator 2020 and 2024, while AVLxPilot connects X-Plane 11 and X-Plane 12 to the same AVL Network."
            />
          </Reveal>
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {[
              "Microsoft Flight Simulator 2020",
              "Microsoft Flight Simulator 2024",
              "X-Plane 11",
              "X-Plane 12",
            ].map((simulator) => (
              <Card key={simulator}>
                <CardContent className="flex items-center gap-4 p-6">
                  <Plane className="text-primary size-6" aria-hidden="true" />
                  <span className="font-semibold">{simulator}</span>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <Reveal>
            <Intro
              eyebrow="Network dispatch"
              title="Latest announcements"
              description="Published notices from the AVL Network database."
            />
          </Reveal>
          <Button asChild variant="outline">
            <Link href="/announcements">{l("All announcements")}</Link>
          </Button>
        </div>
        <RevealGroup className="mt-10 grid gap-4 md:grid-cols-3">
          {announcements.length ? (
            announcements.map((item) => (
              <Card className="surface-interactive" key={item.id}>
                <CardContent className="p-6">
                  <Badge variant="outline">{item.category}</Badge>
                  <h3 className="mt-5 text-xl font-semibold">
                    <Link href={`/announcements/${item.slug}`}>
                      {item.title}
                    </Link>
                  </h3>
                  <p className="text-muted-foreground mt-3 text-sm leading-6">
                    {item.excerpt}
                  </p>
                  <time
                    className="text-muted-foreground mt-5 block text-xs"
                    dateTime={item.publishedAtUtc}
                  >
                    {formatUtcDate(item.publishedAtUtc)}
                  </time>
                </CardContent>
              </Card>
            ))
          ) : (
            <Card className="md:col-span-3">
              <CardContent className="text-muted-foreground p-6">
                {l("No announcements are published yet.")}
              </CardContent>
            </Card>
          )}
        </RevealGroup>
      </section>

      <section className="border-border bg-card/35 border-y">
        <div className="mx-auto max-w-4xl px-4 py-24 sm:px-6 lg:px-8">
          <Reveal>
            <Intro
              eyebrow="Answers"
              title="Frequently asked questions"
              description="Published guidance maintained in the AVL support knowledge base."
            />
          </Reveal>
          <div className="mt-10 divide-y rounded-2xl border">
            {faqs.length ? (
              faqs.map((faq) => (
                <details className="group open:bg-card p-5" key={faq.id}>
                  <summary className="cursor-pointer list-none font-semibold">
                    {faq.question}
                  </summary>
                  <div className="text-muted-foreground mt-4 space-y-3 text-sm leading-6">
                    <FaqBlocks faq={faq} />
                  </div>
                </details>
              ))
            ) : (
              <p className="text-muted-foreground p-6">
                {l("No FAQ articles are published yet.")}
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <Reveal>
          <div className="aviation-grid border-primary/20 bg-card rounded-3xl border px-6 py-16 text-center sm:px-12">
            <p className="text-primary text-xs font-semibold tracking-[.16em] uppercase">
              {l("Ready when you are")}
            </p>
            <h2 className="mx-auto mt-4 max-w-3xl text-3xl font-semibold tracking-[-.04em] sm:text-5xl">
              {l("Build your pilot record one serious sector at a time.")}
            </h2>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <LandingPrimaryActions secondary="docs" />
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
