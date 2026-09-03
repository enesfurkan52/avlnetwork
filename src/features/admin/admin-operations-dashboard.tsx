"use client";

import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Database,
  Gauge,
  Headphones,
  KeyRound,
  LoaderCircle,
  Plane,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  UserRoundPlus,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Button } from "@/components/ui/button";
import type { getAdminOverview } from "@/server/admin-overview";

type AdminOverview = Awaited<ReturnType<typeof getAdminOverview>>;
type Range = AdminOverview["range"];
type Comparison = {
  current: number;
  previous: number;
  changePercent: number | null;
} | null;

const rangeLabels: Record<Range, string> = {
  "24h": "24 hours",
  "7d": "7 days",
  "30d": "30 days",
};

const priorityColors: Record<string, string> = {
  HIGH: "#fb7185",
  NORMAL: "#60a5fa",
  LOW: "#34d399",
};

function number(value: number | null) {
  return value === null ? "Restricted" : value.toLocaleString("en-US");
}

function duration(minutes: number | null) {
  if (minutes === null) return "No completed sample";
  if (minutes < 60) return `${Math.round(minutes)}m`;
  return `${(minutes / 60).toFixed(1)}h`;
}

function timeLabel(value: string, range: Range) {
  const date = new Date(value);
  return range === "24h"
    ? date.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
      });
}

function Change({ comparison }: { comparison: Comparison }) {
  if (!comparison) return null;
  if (comparison.changePercent === null)
    return <span className="text-sky-300">New in range</span>;
  const positive = comparison.changePercent >= 0;
  const Icon = positive ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={positive ? "text-emerald-400" : "text-rose-400"}
      title={`${comparison.previous.toLocaleString("en-US")} in the previous period`}
    >
      <Icon aria-hidden className="mr-1 inline size-3" />
      {Math.abs(comparison.changePercent).toFixed(1)}%
    </span>
  );
}

function MetricCard({
  title,
  value,
  detail,
  icon: Icon,
  comparison,
  tone = "sky",
}: {
  title: string;
  value: number | null;
  detail: string;
  icon: typeof Activity;
  comparison?: Comparison;
  tone?: "sky" | "emerald" | "amber" | "rose" | "violet";
}) {
  const tones = {
    sky: "border-sky-400/15 bg-sky-400/8 text-sky-300",
    emerald: "border-emerald-400/15 bg-emerald-400/8 text-emerald-300",
    amber: "border-amber-400/15 bg-amber-400/8 text-amber-300",
    rose: "border-rose-400/15 bg-rose-400/8 text-rose-300",
    violet: "border-violet-400/15 bg-violet-400/8 text-violet-300",
  };
  return (
    <article className="admin-panel group relative overflow-hidden rounded-2xl border border-white/8 bg-[#0a0a0a] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-zinc-500">{title}</p>
          <p className="mt-3 text-2xl font-semibold tracking-[-.04em] text-zinc-50">
            {number(value)}
          </p>
        </div>
        <span
          className={`flex size-9 items-center justify-center rounded-xl border ${tones[tone]}`}
        >
          <Icon aria-hidden className="size-4" />
        </span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 text-[11px]">
        <span className="truncate text-zinc-600">{detail}</span>
        <Change comparison={comparison ?? null} />
      </div>
    </article>
  );
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center text-sm text-zinc-600">
      {message}
    </div>
  );
}

function ServiceHealth({ health }: { health: AdminOverview["health"] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {Object.entries(health).map(([service, status]) => (
        <div
          className="flex items-center justify-between rounded-xl border border-white/7 bg-black/25 px-3 py-2.5"
          key={service}
        >
          <span className="flex items-center gap-2 text-xs font-medium text-zinc-400">
            <span
              className={`size-1.5 rounded-full ${
                status.healthy
                  ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,.7)]"
                  : "bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,.7)]"
              }`}
            />
            {service}
          </span>
          <span className="font-mono text-[10px] text-zinc-600">
            {"latencyMs" in status
              ? `${status.latencyMs.toFixed(1)} ms`
              : status.healthy
                ? "ready"
                : "down"}
          </span>
        </div>
      ))}
    </div>
  );
}

export function AdminOperationsDashboard({
  initialOverview,
  operator,
}: {
  initialOverview: AdminOverview;
  operator: { displayName: string; pilotId: string };
}) {
  const [overview, setOverview] = useState(initialOverview);
  const [range, setRange] = useState<Range>(initialOverview.range);
  const [snapshotTime, setSnapshotTime] = useState(() => Date.now());
  const [loading, setLoading] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);

  const refresh = useCallback(async (nextRange: Range, quiet = false) => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    if (!quiet) setLoading(true);
    try {
      const response = await fetch(
        `/api/v1/admin/overview?range=${nextRange}`,
        {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        },
      );
      if (!response.ok) throw new Error("Operational metrics unavailable");
      setOverview((await response.json()) as AdminOverview);
      setSnapshotTime(Date.now());
      setRange(nextRange);
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh(range, true);
    }, 120_000);
    return () => {
      window.clearInterval(timer);
      activeRequest.current?.abort();
    };
  }, [range, refresh]);

  const activityAvailable = useMemo(
    () =>
      overview.timeline.some(
        (item) =>
          (item.activeUsers ?? 0) +
            (item.registrations ?? 0) +
            (item.flightPlans ?? 0) >
          0,
      ),
    [overview.timeline],
  );
  const securityAvailable = useMemo(
    () =>
      overview.timeline.some(
        (item) =>
          (item.failedLogins ?? 0) +
            (item.securityEvents ?? 0) +
            (item.rateLimitEvents ?? 0) >
          0,
      ),
    [overview.timeline],
  );
  const operationalDelayMinutes =
    overview.dataFreshness.latestOperationalBucketUtc === null
      ? null
      : Math.max(
          0,
          Math.round(
            (snapshotTime -
              new Date(
                overview.dataFreshness.latestOperationalBucketUtc,
              ).getTime()) /
              60_000,
          ),
        );

  const primaryCards = [
    {
      title: "Connected pilots",
      value: overview.totals.activePilots,
      detail: "Live Redis aircraft index",
      icon: Radio,
      tone: "emerald" as const,
    },
    {
      title: "Active AVLpilot sessions",
      value: overview.totals.activeAvlpilotSessions,
      detail: "Unrevoked authenticated sessions",
      icon: Plane,
      tone: "sky" as const,
    },
    {
      title: "Active flight plans",
      value: overview.totals.activeFlightPlans,
      detail: `${overview.totals.activeFlights} departed`,
      icon: Activity,
      comparison: overview.comparisons.flightPlans,
      tone: "violet" as const,
    },
    {
      title: "Open tickets",
      value: overview.totals.openTickets,
      detail:
        overview.totals.overdueTickets === null
          ? "Restricted by permission"
          : `${overview.totals.overdueTickets} SLA breach`,
      icon: Ticket,
      comparison: overview.comparisons.tickets,
      tone: "amber" as const,
    },
  ];
  const secondaryCards = [
    {
      title: "Total users",
      value: overview.totals.users,
      detail:
        overview.totals.emailVerificationRate === null
          ? "Restricted by permission"
          : `${overview.totals.emailVerificationRate}% verified`,
      icon: Users,
      comparison: overview.comparisons.registrations,
    },
    {
      title: "New applications",
      value: overview.totals.newApplications,
      detail:
        overview.totals.pendingAccounts === null
          ? "Restricted by permission"
          : `${overview.totals.pendingAccounts} awaiting verification`,
      icon: UserRoundPlus,
      comparison: overview.comparisons.applications,
    },
    {
      title: "Duplicate reviews",
      value: overview.totals.duplicateReviews,
      detail:
        overview.totals.suspendedAccounts === null
          ? "Restricted by permission"
          : `${overview.totals.suspendedAccounts} suspended accounts`,
      icon: ShieldCheck,
      tone: "violet" as const,
    },
    {
      title: "Security events",
      value: overview.totals.securityEvents,
      detail:
        overview.totals.suspiciousLogins === null
          ? "Restricted by permission"
          : `${overview.totals.suspiciousLogins} suspicious auth events`,
      icon: ShieldAlert,
      tone: "rose" as const,
    },
  ];

  return (
    <div className="mx-auto max-w-[105rem] space-y-5">
      <header className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div>
          <p className="text-[10px] font-semibold tracking-[.18em] text-sky-400 uppercase">
            AVL Network · Operations intelligence
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-[-.04em] text-white sm:text-3xl">
            Welcome back, {operator.displayName}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Real infrastructure, account, security and support telemetry for{" "}
            {operator.pilotId}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-white/8 bg-black/30 p-1">
            {(Object.keys(rangeLabels) as Range[]).map((value) => (
              <button
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  range === value
                    ? "bg-white/9 text-white shadow-sm"
                    : "text-zinc-600 hover:text-zinc-300"
                }`}
                disabled={loading}
                key={value}
                onClick={() => void refresh(value)}
                type="button"
              >
                {rangeLabels[value]}
              </button>
            ))}
          </div>
          <Button
            aria-label="Refresh operational metrics"
            className="rounded-xl border-white/8 bg-black/30 text-zinc-400 hover:bg-white/5 hover:text-white"
            disabled={loading}
            onClick={() => void refresh(range)}
            size="icon-sm"
            variant="outline"
          >
            {loading ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : (
              <RefreshCw aria-hidden />
            )}
          </Button>
        </div>
      </header>

      {operationalDelayMinutes !== null && operationalDelayMinutes > 180 ? (
        <div className="flex items-center gap-3 rounded-xl border border-amber-400/15 bg-amber-400/6 px-4 py-3 text-xs text-amber-200">
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          Hourly service rollups are {operationalDelayMinutes} minutes behind.
          Live counts and health probes remain current.
        </div>
      ) : null}

      <section
        aria-label="Live operational metrics"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {primaryCards.map((card) => (
          <MetricCard {...card} key={card.title} />
        ))}
      </section>

      <section className="grid gap-5 2xl:grid-cols-[minmax(0,1.7fr)_minmax(22rem,.8fr)]">
        <article className="admin-panel rounded-2xl border border-white/8 bg-[#090909] p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Network activity
              </h2>
              <p className="mt-1 text-xs text-zinc-600">
                Unique actors, filed plans and registrations · server aggregated
              </p>
            </div>
            <p className="font-mono text-[10px] text-zinc-700">
              Updated{" "}
              {new Date(overview.generatedAtUtc).toLocaleTimeString("en-GB")}
            </p>
          </div>
          <div className="mt-5 h-72">
            {activityAvailable ? (
              <ResponsiveContainer height="100%" width="100%">
                <AreaChart data={overview.timeline}>
                  <defs>
                    <linearGradient
                      id="activeUsersFill"
                      x1="0"
                      x2="0"
                      y1="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#38bdf8"
                        stopOpacity={0.28}
                      />
                      <stop offset="100%" stopColor="#38bdf8" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient
                      id="flightPlansFill"
                      x1="0"
                      x2="0"
                      y1="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#a78bfa"
                        stopOpacity={0.22}
                      />
                      <stop offset="100%" stopColor="#a78bfa" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="rgba(255,255,255,.045)"
                    vertical={false}
                  />
                  <XAxis
                    axisLine={false}
                    dataKey="bucketStartUtc"
                    fontSize={10}
                    tickFormatter={(value: string) => timeLabel(value, range)}
                    tickLine={false}
                    tickMargin={12}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    fontSize={10}
                    tickLine={false}
                    width={28}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#080808",
                      border: "1px solid rgba(255,255,255,.1)",
                      borderRadius: 12,
                      color: "#e4e4e7",
                      fontSize: 12,
                    }}
                    labelFormatter={(value) =>
                      new Date(String(value)).toLocaleString("en-GB")
                    }
                  />
                  <Area
                    dataKey="activeUsers"
                    fill="url(#activeUsersFill)"
                    name="Active users"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    type="monotone"
                  />
                  <Area
                    dataKey="flightPlans"
                    fill="url(#flightPlansFill)"
                    name="Filed flight plans"
                    stroke="#a78bfa"
                    strokeWidth={1.8}
                    type="monotone"
                  />
                  <Area
                    dataKey="registrations"
                    fill="transparent"
                    name="New users"
                    stroke="#34d399"
                    strokeDasharray="4 5"
                    strokeWidth={1.5}
                    type="monotone"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart message="No activity was recorded in this range." />
            )}
          </div>
        </article>

        <article className="admin-panel rounded-2xl border border-white/8 bg-[#090909] p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Live service health</h2>
              <p className="mt-1 text-xs text-zinc-600">
                Direct dependency probes
              </p>
            </div>
            <Gauge aria-hidden className="size-4 text-emerald-400" />
          </div>
          <div className="mt-5">
            <ServiceHealth health={overview.health} />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/7 bg-black/25 p-3">
              <p className="text-[10px] text-zinc-600">App RSS</p>
              <p className="mt-1 font-mono text-sm text-zinc-200">
                {(overview.process.rssBytes / 1024 / 1024).toFixed(1)} MB
              </p>
            </div>
            <div className="rounded-xl border border-white/7 bg-black/25 p-3">
              <p className="text-[10px] text-zinc-600">Heap used</p>
              <p className="mt-1 font-mono text-sm text-zinc-200">
                {(overview.process.heapUsedBytes / 1024 / 1024).toFixed(1)} MB
              </p>
            </div>
          </div>
          <div className="mt-2 rounded-xl border border-white/7 bg-black/25 p-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[10px] text-zinc-600">
                Security audit export
              </span>
              <span
                className={`text-[10px] font-semibold uppercase ${
                  overview.auditExport?.state === "healthy"
                    ? "text-emerald-400"
                    : overview.auditExport
                      ? "text-amber-400"
                      : "text-zinc-700"
                }`}
              >
                {overview.auditExport?.state.replaceAll("_", " ") ??
                  "restricted"}
              </span>
            </div>
          </div>
        </article>
      </section>

      <section
        aria-label="Account and security metrics"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {secondaryCards.map((card) => (
          <MetricCard {...card} key={card.title} />
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <article className="admin-panel rounded-2xl border border-white/8 bg-[#090909] p-5">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl border border-rose-400/15 bg-rose-400/8 text-rose-300">
              <KeyRound aria-hidden className="size-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold">
                Authentication & security
              </h2>
              <p className="mt-0.5 text-xs text-zinc-600">
                Failures, policy events and rate-limit activity
              </p>
            </div>
          </div>
          <div className="mt-5 h-64">
            {securityAvailable ? (
              <ResponsiveContainer height="100%" width="100%">
                <BarChart data={overview.timeline}>
                  <CartesianGrid
                    stroke="rgba(255,255,255,.045)"
                    vertical={false}
                  />
                  <XAxis
                    axisLine={false}
                    dataKey="bucketStartUtc"
                    fontSize={10}
                    tickFormatter={(value: string) => timeLabel(value, range)}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    fontSize={10}
                    tickLine={false}
                    width={28}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#080808",
                      border: "1px solid rgba(255,255,255,.1)",
                      borderRadius: 12,
                      color: "#e4e4e7",
                      fontSize: 12,
                    }}
                  />
                  <Bar
                    dataKey="failedLogins"
                    fill="#fb7185"
                    name="Failed logins"
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    dataKey="securityEvents"
                    fill="#a78bfa"
                    name="Security events"
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    dataKey="rateLimitEvents"
                    fill="#fbbf24"
                    name="Rate limits"
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart message="No permitted security events in this range." />
            )}
          </div>
        </article>

        <article className="admin-panel rounded-2xl border border-white/8 bg-[#090909] p-5">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl border border-amber-400/15 bg-amber-400/8 text-amber-300">
              <Headphones aria-hidden className="size-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold">Support operations</h2>
              <p className="mt-0.5 text-xs text-zinc-600">
                Priority, SLA and current ownership
              </p>
            </div>
          </div>
          {overview.ticketPerformance ? (
            <div className="mt-5 grid gap-5 sm:grid-cols-[12rem_minmax(0,1fr)]">
              <div className="h-48">
                {overview.ticketPriorities.length ? (
                  <ResponsiveContainer height="100%" width="100%">
                    <PieChart>
                      <Pie
                        data={overview.ticketPriorities}
                        dataKey="count"
                        innerRadius={48}
                        nameKey="severity"
                        outerRadius={72}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {overview.ticketPriorities.map((item) => (
                          <Cell
                            fill={priorityColors[item.severity] ?? "#71717a"}
                            key={item.severity}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          background: "#080808",
                          border: "1px solid rgba(255,255,255,.1)",
                          borderRadius: 12,
                          color: "#e4e4e7",
                          fontSize: 12,
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyChart message="No open tickets." />
                )}
              </div>
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-white/7 bg-black/25 p-3">
                    <p className="text-[10px] text-zinc-600">First reply</p>
                    <p className="mt-1 text-sm font-semibold">
                      {duration(
                        overview.ticketPerformance.averageFirstResponseMinutes,
                      )}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/7 bg-black/25 p-3">
                    <p className="text-[10px] text-zinc-600">Resolution</p>
                    <p className="mt-1 text-sm font-semibold">
                      {duration(
                        overview.ticketPerformance.averageResolutionMinutes,
                      )}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/7 bg-black/25 p-3">
                    <p className="text-[10px] text-zinc-600">SLA breaches</p>
                    <p className="mt-1 text-sm font-semibold text-rose-300">
                      {overview.ticketPerformance.slaBreaches}
                    </p>
                  </div>
                </div>
                <div className="max-h-32 space-y-1 overflow-y-auto">
                  {overview.supportWorkload.map((agent) => (
                    <div
                      className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-white/[.025]"
                      key={agent.userId ?? "unassigned"}
                    >
                      <span className="truncate text-zinc-400">
                        {agent.label}
                      </span>
                      <span className="font-mono text-zinc-600">
                        {agent.open} open · {agent.overdue} late
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-5 h-48">
              <EmptyChart message="Support metrics are restricted for this role." />
            </div>
          )}
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(22rem,.9fr)]">
        <article className="admin-panel rounded-2xl border border-white/8 bg-[#090909] p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Recent admin operations</h2>
              <p className="mt-1 text-xs text-zinc-600">
                Redacted append-only audit references
              </p>
            </div>
            <ShieldCheck aria-hidden className="size-4 text-sky-300" />
          </div>
          <div className="mt-4 divide-y divide-white/6">
            {overview.recentAdminActions.length ? (
              overview.recentAdminActions.map((action) => (
                <div
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 py-3"
                  key={action.id}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-zinc-300">
                      {action.event.replaceAll("_", " ")}
                    </p>
                    <p className="mt-1 truncate text-[10px] text-zinc-600">
                      Audit #{action.id} ·{" "}
                      {action.actor
                        ? `AVL${action.actor.pilotNumber} · ${action.actor.displayName}`
                        : "System actor"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`text-[10px] font-semibold ${
                        action.outcome === "SUCCESS"
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }`}
                    >
                      {action.outcome}
                    </p>
                    <p className="mt-1 text-[10px] text-zinc-700">
                      {new Date(action.createdAtUtc).toLocaleString("en-GB")}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <p className="py-12 text-center text-sm text-zinc-600">
                No permitted admin audit events.
              </p>
            )}
          </div>
        </article>

        <article className="admin-panel rounded-2xl border border-white/8 bg-[#090909] p-5">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl border border-sky-400/15 bg-sky-400/8 text-sky-300">
              <Database aria-hidden className="size-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold">Release integrity</h2>
              <p className="mt-0.5 text-xs text-zinc-600">
                Client policy, deploys and schema
              </p>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/7 bg-black/25 p-3">
              <p className="text-[10px] text-zinc-600">Published client</p>
              <p className="mt-1 font-mono text-sm text-zinc-200">
                {overview.release?.version ?? "Unavailable"}
              </p>
            </div>
            <div className="rounded-xl border border-white/7 bg-black/25 p-3">
              <p className="text-[10px] text-zinc-600">Minimum policy</p>
              <p className="mt-1 font-mono text-sm text-zinc-200">
                {overview.clientPolicy?.minimumVersion ?? "Unavailable"}
              </p>
            </div>
          </div>
          <div className="mt-4 space-y-2">
            {overview.deployments.length ? (
              overview.deployments.map((deployment) => (
                <div
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/7 bg-black/25 px-3 py-2.5"
                  key={deployment.id}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-zinc-300">
                      {deployment.service}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[9px] text-zinc-700">
                      {deployment.commitSha}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="truncate font-mono text-[10px] text-zinc-400">
                      {deployment.imageTag}
                    </p>
                    <p className="mt-0.5 text-[9px] text-emerald-400">
                      {deployment.status}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <p className="py-8 text-center text-sm text-zinc-600">
                Deployment metadata is restricted for this role.
              </p>
            )}
          </div>
          {overview.migration ? (
            <div className="mt-3 rounded-xl border border-white/7 bg-black/25 p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="truncate text-[10px] text-zinc-500">
                  {overview.migration.name}
                </span>
                <span className="font-mono text-[9px] text-zinc-700">
                  {overview.migration.checksum}
                </span>
              </div>
            </div>
          ) : null}
        </article>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/6 pt-4 text-[10px] text-zinc-700">
        <span>
          Live snapshot generated{" "}
          {new Date(overview.generatedAtUtc).toLocaleString("en-GB")}
        </span>
        <span>
          DAU {number(overview.totals.dailyActiveUsers)} · WAU{" "}
          {number(overview.totals.weeklyActiveUsers)} · MAU{" "}
          {number(overview.totals.monthlyActiveUsers)}
        </span>
      </footer>
    </div>
  );
}
