"use client";

import { startAuthentication } from "@simplewebauthn/browser";
import {
  Activity,
  ArrowDownToLine,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Filter,
  KeyRound,
  Laptop,
  LoaderCircle,
  MoreHorizontal,
  Radio,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserRoundCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { getAdminUserManagementSummary } from "@/server/admin-users";

export type AdminUser = {
  id: string;
  email: string;
  status: string;
  role: string;
  createdAt: string | Date;
  emailVerifiedAt: string | Date | null;
  profile: {
    pilotNumber: number;
    displayName: string;
    realName: string;
    countryCode: string;
    preferredSimulator: string;
    lastSeenAt: string | Date;
  } | null;
  sessions: readonly {
    id: string;
    clientType: string;
    clientVersion: string | null;
  }[];
  bans: readonly {
    id: string;
    scope: string;
    reasonCode: string;
    startsAt: string | Date;
    expiresAt: string | Date | null;
  }[];
};

export type AdminUserPage = {
  items: AdminUser[];
  nextCursor: string | null;
  pageSize: number;
  totalFiltered: number;
  sort: string;
};

type AdminUserManagementSummary = Awaited<
  ReturnType<typeof getAdminUserManagementSummary>
>;

type Capabilities = {
  export: boolean;
  manageRole: boolean;
  manageUser: boolean;
  securityProfile: boolean;
};

type CriticalAction =
  | {
      action: "role";
      targetUserId: string;
      role: string;
      reason: string;
    }
  | { action: "kick"; targetUserId: string; reason: string }
  | {
      action: "ban";
      targetUserId: string;
      scope: "account" | "network";
      reason: string;
      expiresAt: string | null;
    }
  | {
      action: "unban";
      targetUserId: string;
      banId: string;
      reason: string;
    };

const statusColors: Record<string, string> = {
  ACTIVE: "#34d399",
  PENDING: "#fbbf24",
  SUSPENDED: "#fb7185",
  DISABLED: "#71717a",
  DELETED: "#3f3f46",
};

const roleLabels: Record<string, string> = {
  PILOT: "Pilot",
  STAFF_ADMIN: "Staff Admin",
  SUPER_ADMIN: "Super Admin",
  USER_ADMIN: "User Admin",
  CONTENT_EDITOR: "Content Editor",
  SUPPORT_AGENT: "Support Agent",
};

const durationOptions = [
  { value: "1h", label: "1 hour", milliseconds: 60 * 60 * 1000 },
  { value: "6h", label: "6 hours", milliseconds: 6 * 60 * 60 * 1000 },
  { value: "12h", label: "12 hours", milliseconds: 12 * 60 * 60 * 1000 },
  { value: "24h", label: "24 hours", milliseconds: 24 * 60 * 60 * 1000 },
  { value: "3d", label: "3 days", milliseconds: 3 * 24 * 60 * 60 * 1000 },
  { value: "7d", label: "7 days", milliseconds: 7 * 24 * 60 * 60 * 1000 },
  { value: "30d", label: "30 days", milliseconds: 30 * 24 * 60 * 60 * 1000 },
] as const;

function formatTime(value: string | Date | null) {
  return value
    ? new Date(value).toLocaleString("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Unavailable";
}

function formatRelative(value: string | Date, now: number) {
  const difference = now - new Date(value).getTime();
  const minutes = Math.max(0, Math.round(difference / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function pilotId(user: AdminUser) {
  return user.profile ? `AVL${user.profile.pilotNumber}` : "Unavailable";
}

function initials(user: AdminUser) {
  const source = user.profile?.displayName ?? user.email;
  return source
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function roleInputValue(role: string) {
  if (role === "STAFF_ADMIN") return "superAdmin";
  return role
    .toLowerCase()
    .replace(/_([a-z])/g, (_, value: string) => value.toUpperCase());
}

function roleApiLabel(role: string) {
  return roleLabels[role] ?? role.replaceAll("_", " ");
}

function expiryFor(
  duration: string,
  customExpiry: string,
  now: number,
): string | null | undefined {
  if (duration === "permanent") return null;
  if (duration === "custom") {
    if (!customExpiry) return undefined;
    const parsed = new Date(customExpiry);
    return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : undefined;
  }
  const option = durationOptions.find((item) => item.value === duration);
  return option ? new Date(now + option.milliseconds).toISOString() : undefined;
}

async function requestJson<T>(url: string, body: object): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = (await response.json().catch(() => null)) as
    T | { detail?: string } | null;
  if (!response.ok) {
    throw new Error(
      result &&
        typeof result === "object" &&
        "detail" in result &&
        typeof result.detail === "string"
        ? result.detail
        : "The security verification failed.",
    );
  }
  return result as T;
}

async function mutate(
  url: string,
  method: string,
  action: CriticalAction,
  body: object,
) {
  const challenge = await requestJson<{
    flowId: string;
    options: Parameters<typeof startAuthentication>[0]["optionsJSON"];
  }>("/api/v1/admin/users/action-challenge", action);
  const assertion = await startAuthentication({
    optionsJSON: challenge.options,
  });
  const response = await fetch(url, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...body,
      stepUp: { flowId: challenge.flowId, response: assertion },
    }),
  });
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as {
      detail?: string;
    } | null;
    throw new Error(problem?.detail ?? "The admin action failed.");
  }
}

function MetricCard({
  detail,
  icon: Icon,
  label,
  value,
}: {
  detail: string;
  icon: typeof Users;
  label: string;
  value: string | number;
}) {
  return (
    <article className="admin-panel rounded-2xl border border-white/8 bg-[#090909] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium text-zinc-500">{label}</p>
          <p className="mt-3 text-2xl font-semibold tracking-[-.04em] text-zinc-50">
            {value}
          </p>
        </div>
        <span className="flex size-9 items-center justify-center rounded-xl border border-sky-400/15 bg-sky-400/8 text-sky-300">
          <Icon aria-hidden className="size-4" />
        </span>
      </div>
      <p className="mt-3 text-[10px] text-zinc-700">{detail}</p>
    </article>
  );
}

function UserStatus({ status }: { status: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
      <span
        className="size-1.5 rounded-full"
        style={{ backgroundColor: statusColors[status] ?? "#71717a" }}
      />
      {status}
    </span>
  );
}

export function AdminUsers({
  capabilities,
  initialPage,
  summary,
}: {
  capabilities: Capabilities;
  initialPage: AdminUserPage;
  summary: AdminUserManagementSummary;
}) {
  const [users, setUsers] = useState(initialPage.items);
  const [nextCursor, setNextCursor] = useState(initialPage.nextCursor);
  const [totalFiltered, setTotalFiltered] = useState(initialPage.totalFiltered);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [role, setRole] = useState("all");
  const [sort, setSort] = useState(initialPage.sort);
  const [busy, setBusy] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [reason, setReason] = useState("");
  const [banDuration, setBanDuration] = useState("24h");
  const [customExpiry, setCustomExpiry] = useState("");
  const [nextRole, setNextRole] = useState("pilot");
  const [referenceTime] = useState(() => Date.now());

  const query = useMemo(() => {
    const parameters = new URLSearchParams({ pageSize: "25", sort });
    if (search.trim()) parameters.set("search", search.trim());
    if (status !== "all") parameters.set("status", status);
    if (role !== "all") parameters.set("role", role);
    return parameters;
  }, [role, search, sort, status]);

  async function load(reset: boolean) {
    setBusy("list");
    try {
      const parameters = new URLSearchParams(query);
      if (!reset && nextCursor) parameters.set("cursor", nextCursor);
      const response = await fetch(`/api/v1/admin/users?${parameters}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("The user list could not be loaded.");
      const page = (await response.json()) as AdminUserPage;
      setUsers((current) => (reset ? page.items : [...current, ...page.items]));
      setNextCursor(page.nextCursor);
      setTotalFiltered(page.totalFiltered);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "The user list failed.",
      );
    } finally {
      setBusy(null);
    }
  }

  function openUser(user: AdminUser) {
    setSelectedUser(user);
    setReason("");
    setBanDuration("24h");
    setCustomExpiry("");
    setNextRole(roleInputValue(user.role));
  }

  async function run(action: () => Promise<void>) {
    if (!selectedUser) return;
    if (reason.trim().length < 5) {
      toast.error("Enter a reason of at least five characters.");
      return;
    }
    setBusy(selectedUser.id);
    try {
      await action();
      toast.success("Security action completed and written to the audit log.");
      setSelectedUser(null);
      await load(true);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Admin action failed.",
      );
    } finally {
      setBusy(null);
    }
  }

  function runBan(scope: "account" | "network") {
    if (!selectedUser) return;
    const expiresAt = expiryFor(banDuration, customExpiry, Date.now());
    if (expiresAt === undefined) {
      toast.error("Choose a valid future expiry.");
      return;
    }
    void run(() =>
      mutate(
        `/api/v1/admin/users/${selectedUser.id}/bans`,
        "POST",
        {
          action: "ban",
          targetUserId: selectedUser.id,
          scope,
          reason,
          expiresAt,
        },
        { scope, reason, expiresAt },
      ),
    );
  }

  const roleData = summary.roles
    .map((item) => ({
      name: roleApiLabel(item.role),
      value: item.count,
    }))
    .sort((left, right) => right.value - left.value);
  const maxRoleCount = Math.max(1, ...roleData.map((item) => item.value));

  return (
    <div className="mx-auto max-w-[1700px] space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-[10px] font-semibold tracking-[.18em] text-sky-300 uppercase">
            Identity operations
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-.045em] text-zinc-50">
            User management
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-zinc-500">
            Account intelligence, session security and controlled enforcement.
            Pilot IDs remain permanent and read-only.
          </p>
        </div>
        {capabilities.export ? (
          <Button
            asChild
            className="rounded-xl border-white/8 bg-white/[.035] text-zinc-300 hover:bg-white/[.07] hover:text-white"
            variant="outline"
          >
            <a href="/api/v1/admin/exports/users">
              <ArrowDownToLine aria-hidden />
              Export verified view
            </a>
          </Button>
        ) : null}
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <MetricCard
          detail="All non-deleted accounts"
          icon={Users}
          label="Total users"
          value={summary.totals.users}
        />
        <MetricCard
          detail="Seen during the last 15 minutes"
          icon={Activity}
          label="Recently active"
          value={summary.totals.recentlyActive}
        />
        <MetricCard
          detail={`${summary.totals.verificationRate.toFixed(1)}% verification rate`}
          icon={UserRoundCheck}
          label="Verified users"
          value={summary.totals.verified}
        />
        <MetricCard
          detail="Unrevoked web and client sessions"
          icon={KeyRound}
          label="Active sessions"
          value={summary.totals.activeSessions}
        />
        <MetricCard
          detail="Authenticated native client sessions"
          icon={Radio}
          label="AVLpilot sessions"
          value={summary.totals.activeAvlpilotSessions}
        />
        <MetricCard
          detail="Account and network restrictions"
          icon={ShieldAlert}
          label="Active bans"
          value={summary.totals.activeBans}
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,.7fr)]">
        <article className="admin-panel rounded-2xl border border-white/8 bg-[#090909] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Registration velocity
              </h2>
              <p className="mt-1 text-xs text-zinc-600">
                Daily accounts and seven-day moving average · real database
                records
              </p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-semibold tracking-tight text-zinc-50">
                {summary.totals.newUsers30d}
              </p>
              <p className="text-[10px] text-zinc-600">new users / 30 days</p>
            </div>
          </div>
          <div className="mt-5 h-64">
            <ResponsiveContainer height="100%" width="100%">
              <AreaChart data={summary.registrations}>
                <defs>
                  <linearGradient id="users-fill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="rgba(255,255,255,.045)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  axisLine={false}
                  dataKey="date"
                  minTickGap={32}
                  tick={{ fill: "#52525b", fontSize: 10 }}
                  tickFormatter={(value: string) =>
                    new Date(`${value}T00:00:00Z`).toLocaleDateString("en-GB", {
                      day: "2-digit",
                      month: "short",
                    })
                  }
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tick={{ fill: "#52525b", fontSize: 10 }}
                  tickLine={false}
                  width={24}
                />
                <Tooltip
                  contentStyle={{
                    background: "#0b0b0b",
                    border: "1px solid rgba(255,255,255,.1)",
                    borderRadius: 12,
                    boxShadow: "0 18px 60px rgba(0,0,0,.45)",
                  }}
                  labelStyle={{ color: "#a1a1aa", fontSize: 11 }}
                />
                <Area
                  dataKey="registrations"
                  fill="url(#users-fill)"
                  name="Registrations"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  type="monotone"
                />
                <Area
                  dataKey="movingAverage"
                  fill="transparent"
                  name="7-day average"
                  stroke="#a78bfa"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  type="monotone"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="admin-panel grid gap-5 rounded-2xl border border-white/8 bg-[#090909] p-5 sm:grid-cols-2 xl:grid-cols-1">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Account status
            </h2>
            <p className="mt-1 text-xs text-zinc-600">
              Current account distribution
            </p>
            <div className="mt-2 h-44">
              <ResponsiveContainer height="100%" width="100%">
                <PieChart>
                  <Pie
                    cx="50%"
                    cy="50%"
                    data={summary.statuses.map((item) => ({
                      name: item.status,
                      value: item.count,
                    }))}
                    dataKey="value"
                    innerRadius={48}
                    outerRadius={68}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {summary.statuses.map((item) => (
                      <Cell
                        fill={statusColors[item.status] ?? "#71717a"}
                        key={item.status}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: "#0b0b0b",
                      border: "1px solid rgba(255,255,255,.1)",
                      borderRadius: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-3">
              {summary.statuses.map((item) => (
                <span
                  className="inline-flex items-center gap-1.5 text-[10px] text-zinc-500"
                  key={item.status}
                >
                  <span
                    className="size-1.5 rounded-full"
                    style={{
                      backgroundColor: statusColors[item.status] ?? "#71717a",
                    }}
                  />
                  {item.status} {item.count}
                </span>
              ))}
            </div>
          </div>

          <div className="border-t border-white/7 pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5 xl:border-t xl:border-l-0 xl:pt-4 xl:pl-0">
            <h3 className="text-xs font-semibold text-zinc-300">Role mix</h3>
            <div className="mt-3 space-y-3">
              {roleData.map((item) => (
                <div key={item.name}>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-zinc-500">{item.name}</span>
                    <span className="font-mono text-zinc-400">
                      {item.value}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 to-violet-400"
                      style={{
                        width: `${Math.max(4, (item.value / maxRoleCount) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </article>
      </section>

      <section className="admin-panel overflow-hidden rounded-2xl border border-white/8 bg-[#080808]">
        <header className="border-b border-white/7 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                User directory
              </h2>
              <p className="mt-1 text-xs text-zinc-600">
                {totalFiltered.toLocaleString("en-US")} permitted record
                {totalFiltered === 1 ? "" : "s"} · server-side filtering and
                pagination
              </p>
            </div>
            <span className="flex items-center gap-2 rounded-lg border border-white/7 bg-white/[.025] px-2.5 py-1.5 text-[10px] text-zinc-600">
              <Clock3 aria-hidden className="size-3" />
              Updated {formatTime(summary.generatedAtUtc)}
            </span>
          </div>

          <form
            className="mt-4 grid gap-2 lg:grid-cols-[minmax(16rem,1fr)_11rem_11rem_11rem_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              void load(true);
            }}
          >
            <div className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-600"
              />
              <Input
                aria-label="Search users"
                className="rounded-xl border-white/8 bg-black/35 pl-9"
                maxLength={120}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Pilot ID, email or name"
                value={search}
              />
            </div>
            <Select onValueChange={setStatus} value={status}>
              <SelectTrigger
                aria-label="Account status"
                className="rounded-xl border-white/8 bg-black/35"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="SUSPENDED">Suspended</SelectItem>
                <SelectItem value="DISABLED">Disabled</SelectItem>
              </SelectContent>
            </Select>
            <Select onValueChange={setRole} value={role}>
              <SelectTrigger
                aria-label="Account role"
                className="rounded-xl border-white/8 bg-black/35"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All roles</SelectItem>
                <SelectItem value="PILOT">Pilot</SelectItem>
                <SelectItem value="SUPER_ADMIN">Super Admin</SelectItem>
                <SelectItem value="USER_ADMIN">User Admin</SelectItem>
                <SelectItem value="CONTENT_EDITOR">Content Editor</SelectItem>
                <SelectItem value="SUPPORT_AGENT">Support Agent</SelectItem>
              </SelectContent>
            </Select>
            <Select onValueChange={setSort} value={sort}>
              <SelectTrigger
                aria-label="Sort users"
                className="rounded-xl border-white/8 bg-black/35"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest first</SelectItem>
                <SelectItem value="oldest">Oldest first</SelectItem>
                <SelectItem value="lastSeen">Recently active</SelectItem>
                <SelectItem value="pilotId">Highest Pilot ID</SelectItem>
                <SelectItem value="name">Name A–Z</SelectItem>
              </SelectContent>
            </Select>
            <Button
              className="rounded-xl"
              disabled={busy === "list"}
              type="submit"
            >
              {busy === "list" ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : (
                <Filter aria-hidden />
              )}
              Apply
            </Button>
          </form>
        </header>

        <div className="hidden max-h-[680px] overflow-auto lg:block">
          <table className="w-full min-w-[1120px] text-left">
            <thead className="sticky top-0 z-10 bg-[#0b0b0b]/98 text-[10px] tracking-[.1em] text-zinc-600 uppercase backdrop-blur">
              <tr>
                <th className="px-5 py-3 font-medium">Identity</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Simulator</th>
                <th className="px-4 py-3 font-medium">Sessions</th>
                <th className="px-4 py-3 font-medium">Last activity</th>
                <th className="px-4 py-3 font-medium">Security</th>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {users.map((user) => (
                <tr
                  className="group transition-colors hover:bg-white/[.025]"
                  key={user.id}
                >
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/10 bg-sky-400/[.05] text-xs font-semibold text-sky-300">
                        {initials(user)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <strong className="truncate text-xs text-zinc-200">
                            {user.profile?.displayName ?? "Incomplete profile"}
                          </strong>
                          {user.emailVerifiedAt ? (
                            <CheckCircle2
                              aria-label="Email verified"
                              className="size-3 text-emerald-400"
                            />
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-[10px] text-zinc-600">
                          <span className="font-mono text-zinc-500">
                            {pilotId(user)}
                          </span>{" "}
                          · {user.email}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <UserStatus status={user.status} />
                  </td>
                  <td className="px-4 py-3.5 text-xs text-zinc-400">
                    {roleApiLabel(user.role)}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-zinc-500">
                    {user.profile?.preferredSimulator.replace("_", " ") ??
                      "Unavailable"}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2 text-xs text-zinc-400">
                      <Laptop aria-hidden className="size-3.5 text-zinc-600" />
                      {user.sessions.length}
                    </div>
                  </td>
                  <td
                    className="px-4 py-3.5 text-xs text-zinc-500"
                    title={formatTime(user.profile?.lastSeenAt ?? null)}
                  >
                    {user.profile
                      ? formatRelative(user.profile.lastSeenAt, referenceTime)
                      : "Unavailable"}
                  </td>
                  <td className="px-4 py-3.5">
                    {user.bans.length ? (
                      <Badge className="border-rose-400/15 bg-rose-400/8 text-rose-300">
                        {user.bans.length} active restriction
                      </Badge>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[10px] text-emerald-400/80">
                        <ShieldCheck aria-hidden className="size-3" />
                        Clear
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {capabilities.manageUser ||
                    capabilities.manageRole ||
                    capabilities.securityProfile ? (
                      <Button
                        className="rounded-lg border-white/8 bg-white/[.025] text-zinc-400 hover:bg-white/[.06] hover:text-white"
                        onClick={() => openUser(user)}
                        size="sm"
                        variant="outline"
                      >
                        Manage
                        <MoreHorizontal aria-hidden />
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="divide-y divide-white/7 lg:hidden">
          {users.map((user) => (
            <article className="space-y-3 p-4" key={user.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/10 bg-sky-400/[.05] text-xs font-semibold text-sky-300">
                    {initials(user)}
                  </span>
                  <div className="min-w-0">
                    <strong className="block truncate text-sm text-zinc-100">
                      {user.profile?.displayName ?? "Incomplete profile"}
                    </strong>
                    <span className="font-mono text-[10px] text-zinc-600">
                      {pilotId(user)}
                    </span>
                  </div>
                </div>
                <UserStatus status={user.status} />
              </div>
              <div className="grid grid-cols-2 gap-3 text-[10px] text-zinc-600">
                <span>{roleApiLabel(user.role)}</span>
                <span>{user.sessions.length} active session(s)</span>
                <span>{user.profile?.preferredSimulator ?? "Unavailable"}</span>
                <span>
                  {user.profile
                    ? formatRelative(user.profile.lastSeenAt, referenceTime)
                    : "Unavailable"}
                </span>
              </div>
              {capabilities.manageUser ||
              capabilities.manageRole ||
              capabilities.securityProfile ? (
                <Button
                  className="w-full rounded-xl border-white/8 bg-white/[.025]"
                  onClick={() => openUser(user)}
                  size="sm"
                  variant="outline"
                >
                  Review account
                  <ArrowUpRight aria-hidden />
                </Button>
              ) : null}
            </article>
          ))}
        </div>

        {!users.length ? (
          <div className="px-5 py-16 text-center">
            <Users aria-hidden className="mx-auto size-8 text-zinc-800" />
            <p className="mt-3 text-sm text-zinc-500">
              No permitted users match these filters.
            </p>
          </div>
        ) : null}

        {nextCursor ? (
          <footer className="flex items-center justify-between border-t border-white/7 px-5 py-4">
            <p className="text-[10px] text-zinc-700">
              Showing {users.length} of {totalFiltered}
            </p>
            <Button
              className="rounded-xl border-white/8 bg-white/[.025]"
              disabled={busy === "list"}
              onClick={() => void load(false)}
              size="sm"
              variant="outline"
            >
              Load next 25
            </Button>
          </footer>
        ) : null}
      </section>

      <Dialog
        onOpenChange={(open) => !open && setSelectedUser(null)}
        open={selectedUser !== null}
      >
        <DialogContent className="admin-shell max-w-3xl border-white/10 bg-[#080808] p-0">
          {selectedUser ? (
            <>
              <DialogHeader className="border-b border-white/8 p-5 pr-14">
                <div className="flex items-center gap-3">
                  <span className="flex size-11 items-center justify-center rounded-xl border border-sky-400/15 bg-sky-400/[.06] text-sm font-semibold text-sky-300">
                    {initials(selectedUser)}
                  </span>
                  <div>
                    <DialogTitle>
                      {selectedUser.profile?.displayName ??
                        "Incomplete profile"}
                    </DialogTitle>
                    <DialogDescription>
                      {pilotId(selectedUser)} · {selectedUser.email}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-5 p-5">
                <section className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-white/7 bg-black/30 p-3">
                    <p className="text-[10px] text-zinc-600">Account status</p>
                    <div className="mt-2">
                      <UserStatus status={selectedUser.status} />
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/7 bg-black/30 p-3">
                    <p className="text-[10px] text-zinc-600">Active sessions</p>
                    <p className="mt-2 text-sm font-semibold text-zinc-200">
                      {selectedUser.sessions.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/7 bg-black/30 p-3">
                    <p className="text-[10px] text-zinc-600">Restrictions</p>
                    <p className="mt-2 text-sm font-semibold text-zinc-200">
                      {selectedUser.bans.length}
                    </p>
                  </div>
                </section>

                {capabilities.securityProfile ? (
                  <Button
                    asChild
                    className="w-full justify-between rounded-xl border-white/8 bg-white/[.025] text-zinc-300"
                    variant="outline"
                  >
                    <Link href={`/admin/users/${selectedUser.id}`}>
                      Open complete security profile
                      <ArrowUpRight aria-hidden />
                    </Link>
                  </Button>
                ) : null}

                {capabilities.manageRole ? (
                  <section className="rounded-2xl border border-white/8 bg-[#0b0b0b] p-4">
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="min-w-52 flex-1 space-y-2">
                        <Label htmlFor="next-user-role">
                          Administrative role
                        </Label>
                        <Select onValueChange={setNextRole} value={nextRole}>
                          <SelectTrigger
                            className="rounded-xl border-white/8 bg-black/35"
                            id="next-user-role"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pilot">Pilot</SelectItem>
                            <SelectItem value="superAdmin">
                              Super Admin
                            </SelectItem>
                            <SelectItem value="userAdmin">
                              User Admin
                            </SelectItem>
                            <SelectItem value="contentEditor">
                              Content Editor
                            </SelectItem>
                            <SelectItem value="supportAgent">
                              Support Agent
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <Button
                        className="rounded-xl"
                        disabled={
                          busy === selectedUser.id ||
                          nextRole === roleInputValue(selectedUser.role)
                        }
                        onClick={() =>
                          void run(() =>
                            mutate(
                              `/api/v1/admin/users/${selectedUser.id}/role`,
                              "PATCH",
                              {
                                action: "role",
                                targetUserId: selectedUser.id,
                                role: nextRole,
                                reason,
                              },
                              { role: nextRole, reason },
                            ),
                          )
                        }
                      >
                        Apply role
                      </Button>
                    </div>
                  </section>
                ) : null}

                {capabilities.manageUser ? (
                  <section className="rounded-2xl border border-rose-400/10 bg-rose-400/[.018] p-4">
                    <div className="flex items-start gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-rose-400/15 bg-rose-400/8 text-rose-300">
                        <ShieldAlert aria-hidden className="size-4" />
                      </span>
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-100">
                          Controlled security action
                        </h3>
                        <p className="mt-1 text-xs leading-5 text-zinc-600">
                          The selected effect, expiry and reason are bound to a
                          one-time passkey challenge. Session and refresh-token
                          revocation is audited.
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="ban-duration">
                          Restriction duration
                        </Label>
                        <Select
                          onValueChange={setBanDuration}
                          value={banDuration}
                        >
                          <SelectTrigger
                            className="rounded-xl border-white/8 bg-black/35"
                            id="ban-duration"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {durationOptions.map((option) => (
                              <SelectItem
                                key={option.value}
                                value={option.value}
                              >
                                {option.label}
                              </SelectItem>
                            ))}
                            <SelectItem value="custom">
                              Custom date and time
                            </SelectItem>
                            <SelectItem value="permanent">Permanent</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {banDuration === "custom" ? (
                        <div className="space-y-2">
                          <Label htmlFor="ban-expiry">Expires at</Label>
                          <Input
                            className="rounded-xl border-white/8 bg-black/35"
                            id="ban-expiry"
                            min={new Date(referenceTime + 5 * 60 * 1000)
                              .toISOString()
                              .slice(0, 16)}
                            onChange={(event) =>
                              setCustomExpiry(event.target.value)
                            }
                            type="datetime-local"
                            value={customExpiry}
                          />
                        </div>
                      ) : (
                        <div className="rounded-xl border border-white/7 bg-black/25 p-3">
                          <p className="text-[10px] text-zinc-600">
                            Effective until
                          </p>
                          <p className="mt-1 text-xs text-zinc-300">
                            {banDuration === "permanent"
                              ? "Permanent until manually revoked"
                              : formatTime(
                                  expiryFor(
                                    banDuration,
                                    customExpiry,
                                    referenceTime,
                                  ) ?? null,
                                )}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 space-y-2">
                      <Label htmlFor="security-action-reason">
                        Required reason
                      </Label>
                      <Textarea
                        className="min-h-24 rounded-xl border-white/8 bg-black/35"
                        id="security-action-reason"
                        maxLength={500}
                        onChange={(event) => setReason(event.target.value)}
                        placeholder="Explain the evidence and operational reason (minimum 5 characters)"
                        value={reason}
                      />
                    </div>

                    <div className="mt-4 grid gap-2 sm:grid-cols-3">
                      <Button
                        className="rounded-xl border-white/8 bg-white/[.035] text-zinc-300"
                        disabled={busy === selectedUser.id}
                        onClick={() =>
                          void run(() =>
                            mutate(
                              `/api/v1/admin/users/${selectedUser.id}/kick`,
                              "POST",
                              {
                                action: "kick",
                                targetUserId: selectedUser.id,
                                reason,
                              },
                              { reason },
                            ),
                          )
                        }
                        variant="outline"
                      >
                        Revoke sessions
                      </Button>
                      <Button
                        className="rounded-xl"
                        disabled={busy === selectedUser.id}
                        onClick={() => runBan("network")}
                        variant="destructive"
                      >
                        Restrict network
                      </Button>
                      <Button
                        className="rounded-xl"
                        disabled={busy === selectedUser.id}
                        onClick={() => runBan("account")}
                        variant="destructive"
                      >
                        Restrict account
                      </Button>
                    </div>

                    {selectedUser.bans.length ? (
                      <div className="mt-4 space-y-2 border-t border-white/7 pt-4">
                        <p className="text-[10px] font-semibold tracking-[.12em] text-zinc-600 uppercase">
                          Active restrictions
                        </p>
                        {selectedUser.bans.map((ban) => (
                          <div
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/7 bg-black/30 p-3"
                            key={ban.id}
                          >
                            <div>
                              <p className="text-xs font-medium text-zinc-300">
                                {ban.scope} restriction
                              </p>
                              <p className="mt-1 text-[10px] text-zinc-600">
                                {ban.expiresAt
                                  ? `Expires ${formatTime(ban.expiresAt)}`
                                  : "Permanent"}{" "}
                                · {ban.reasonCode}
                              </p>
                            </div>
                            <Button
                              className="rounded-lg border-white/8"
                              disabled={busy === selectedUser.id}
                              onClick={() =>
                                void run(() =>
                                  mutate(
                                    `/api/v1/admin/users/${selectedUser.id}/bans`,
                                    "DELETE",
                                    {
                                      action: "unban",
                                      targetUserId: selectedUser.id,
                                      banId: ban.id,
                                      reason,
                                    },
                                    { banId: ban.id, reason },
                                  ),
                                )
                              }
                              size="sm"
                              variant="outline"
                            >
                              Remove
                            </Button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </section>
                ) : null}

                {!capabilities.manageUser && !capabilities.manageRole ? (
                  <div className="rounded-xl border border-white/7 bg-white/[.02] p-4 text-xs text-zinc-600">
                    This role has read-only access to permitted user data.
                  </div>
                ) : null}

                {busy === selectedUser.id ? (
                  <div className="flex items-center justify-center gap-2 text-xs text-zinc-500">
                    <LoaderCircle
                      aria-hidden
                      className="size-4 animate-spin text-sky-300"
                    />
                    Waiting for secure verification…
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
