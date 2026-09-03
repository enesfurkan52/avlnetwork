import {
  Activity,
  FileClock,
  Fingerprint,
  Headphones,
  KeyRound,
  MailCheck,
  Plane,
  Radio,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";

import { Badge } from "@/components/ui/badge";
import { getAdminUserDetail } from "@/server/admin-users";
import { requireAdminPage } from "@/server/admin-page";
import { formatPilotId } from "@/server/security";

function timestamp(value: Date | string | null) {
  return value ? new Date(value).toLocaleString("en-GB") : "Unavailable";
}

function Stat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  icon: typeof Activity;
}) {
  return (
    <article className="admin-panel rounded-2xl border border-white/8 bg-[#0a0a0a] p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-zinc-500">{label}</p>
        <Icon aria-hidden className="size-4 text-sky-300" />
      </div>
      <p className="mt-3 text-xl font-semibold tracking-tight text-zinc-50">
        {value}
      </p>
    </article>
  );
}

function Section({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="admin-panel rounded-2xl border border-white/8 bg-[#090909]">
      <header className="border-b border-white/7 px-5 py-4">
        <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
        {detail ? <p className="mt-1 text-xs text-zinc-600">{detail}</p> : null}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  await requireAdminPage("users.security");
  const user = await getAdminUserDetail((await params).id);
  const pilotId = user.profile
    ? formatPilotId(user.profile.pilotNumber)
    : "Unavailable";
  const activeSessions = user.sessions.filter((session) => !session.revokedAt);

  return (
    <div className="mx-auto max-w-[1500px] space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-xs font-semibold tracking-[.12em] text-sky-300">
              {pilotId}
            </p>
            <Badge className="border-white/10 bg-white/5 text-zinc-300">
              {user.status}
            </Badge>
            <Badge className="border-violet-400/15 bg-violet-400/8 text-violet-300">
              {user.role.replaceAll("_", " ")}
            </Badge>
          </div>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-.04em] text-zinc-50">
            {user.profile?.displayName ?? user.email}
          </h1>
          <p className="mt-2 text-sm text-zinc-500">
            {user.email} · Pilot ID is permanent and cannot be edited.
          </p>
        </div>
        <Link
          className="rounded-xl border border-white/8 bg-white/[.03] px-4 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/[.06] hover:text-white"
          href="/admin/users"
        >
          Back to users
        </Link>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Stat
          icon={KeyRound}
          label="Active sessions"
          value={activeSessions.length}
        />
        <Stat
          icon={Radio}
          label="AVLpilot connections"
          value={user.networkSessionRecords.length}
        />
        <Stat
          icon={Plane}
          label="Flight Plans"
          value={user.flightPlans.length}
        />
        <Stat
          icon={Headphones}
          label="Support tickets"
          value={user.supportTickets.length}
        />
        <Stat
          icon={ShieldAlert}
          label="Active risk signals"
          value={user.riskSignals.length}
        />
        <Stat
          icon={MailCheck}
          label="Email verification"
          value={user.emailVerifiedAt ? "Verified" : "Pending"}
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.05fr_.95fr]">
        <Section
          detail="Account metadata without secrets, hashes or raw device identifiers."
          title="Profile and account"
        >
          <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
            {[
              ["Pilot ID", pilotId],
              ["Display name", user.profile?.displayName ?? "Unavailable"],
              ["Real name", user.profile?.realName ?? "Unavailable"],
              ["Country", user.profile?.countryCode ?? "Unavailable"],
              [
                "Preferred simulator",
                user.profile?.preferredSimulator ?? "Unavailable",
              ],
              ["Registered", timestamp(user.createdAt)],
              ["Email verified", timestamp(user.emailVerifiedAt)],
              ["Last seen", timestamp(user.profile?.lastSeenAt ?? null)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-[11px] text-zinc-600">{label}</dt>
                <dd className="mt-1 text-zinc-200">{value}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section
          detail="Refresh credentials and proof keys are never exposed."
          title="Session security"
        >
          <div className="max-h-[390px] space-y-3 overflow-y-auto pr-1">
            {user.sessions.map((session) => (
              <article
                className="rounded-xl border border-white/7 bg-black/25 p-3 text-xs"
                key={session.id}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Fingerprint
                      aria-hidden
                      className="size-3.5 text-sky-300"
                    />
                    <strong className="text-zinc-200">
                      {session.clientType}
                    </strong>
                    {session.clientVersion ? (
                      <span className="font-mono text-zinc-600">
                        v{session.clientVersion}
                      </span>
                    ) : null}
                  </div>
                  <Badge
                    className={
                      session.revokedAt
                        ? "border-rose-400/15 bg-rose-400/8 text-rose-300"
                        : "border-emerald-400/15 bg-emerald-400/8 text-emerald-300"
                    }
                  >
                    {session.revokedAt ? "Revoked" : "Active"}
                  </Badge>
                </div>
                <p className="mt-2 text-zinc-600">
                  Created {timestamp(session.createdAt)} · Last refreshed{" "}
                  {timestamp(session.lastRefreshedAt)}
                </p>
                {session.revokeReason ? (
                  <p className="mt-1 text-rose-300/80">
                    Reason: {session.revokeReason}
                  </p>
                ) : null}
              </article>
            ))}
            {!user.sessions.length ? (
              <p className="py-8 text-center text-sm text-zinc-600">
                No session history.
              </p>
            ) : null}
          </div>
        </Section>
      </section>

      <Section
        detail="Actual client connection history and confirmed aircraft identity."
        title="AVLpilot connections"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="text-[10px] tracking-[.1em] text-zinc-600 uppercase">
              <tr>
                <th className="pb-3 font-medium">Callsign</th>
                <th className="pb-3 font-medium">Aircraft</th>
                <th className="pb-3 font-medium">Airline / livery</th>
                <th className="pb-3 font-medium">Client</th>
                <th className="pb-3 font-medium">Duration</th>
                <th className="pb-3 font-medium">Distance</th>
                <th className="pb-3 font-medium">Outcome</th>
                <th className="pb-3 font-medium">Ended</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {user.networkSessionRecords.map((record) => (
                <tr key={record.id}>
                  <td className="py-3 font-semibold text-zinc-200">
                    {record.callsign}
                  </td>
                  <td className="py-3 text-zinc-400">
                    {record.actualAircraftIcao ?? record.aircraftIcao}
                    {record.aircraftTitle ? (
                      <span className="block max-w-48 truncate text-[10px] text-zinc-700">
                        {record.aircraftTitle}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-3 text-zinc-400">
                    {record.airlineIcao ?? "—"}
                    {record.livery ? (
                      <span className="block max-w-48 truncate text-[10px] text-zinc-700">
                        {record.livery}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-3 font-mono text-zinc-500">
                    {record.simulator} · {record.clientVersion}
                  </td>
                  <td className="py-3 text-zinc-500">
                    {Math.round(record.durationSeconds / 60)}m
                  </td>
                  <td className="py-3 text-zinc-500">
                    {record.distanceNm.toFixed(1)} NM
                  </td>
                  <td className="py-3 text-zinc-400">
                    {record.lifecycleOutcome ?? record.endReason}
                  </td>
                  <td className="py-3 text-zinc-600">
                    {timestamp(record.endedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!user.networkSessionRecords.length ? (
            <p className="py-10 text-center text-sm text-zinc-600">
              No AVLpilot connection history.
            </p>
          ) : null}
        </div>
      </Section>

      <section className="grid gap-5 xl:grid-cols-3">
        <Section title="Flight Plan history">
          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {user.flightPlans.map((plan) => (
              <article
                className="rounded-xl border border-white/7 bg-black/25 p-3 text-xs"
                key={plan.id}
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-zinc-200">{plan.callsign}</strong>
                  <span className="text-zinc-500">{plan.status}</span>
                </div>
                <p className="mt-2 text-zinc-400">
                  {plan.departure} → {plan.destination}
                </p>
                <p className="mt-1 text-zinc-700">
                  {plan.distanceNm ?? 0} NM · {timestamp(plan.filedAt)}
                </p>
              </article>
            ))}
          </div>
        </Section>

        <Section title="Risk and duplicate review">
          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {user.riskSignals.map((signal) => (
              <article
                className="rounded-xl border border-amber-400/10 bg-amber-400/[.025] p-3 text-xs"
                key={signal.id}
              >
                <strong className="text-amber-200">
                  {signal.type.replaceAll("_", " ")}
                </strong>
                <p className="mt-1 text-zinc-600">
                  {signal.family} · confidence {signal.confidence}% · last seen{" "}
                  {timestamp(signal.lastSeenAt)}
                </p>
              </article>
            ))}
            {user.reviewTargets.map((review) => (
              <Link
                className="block rounded-xl border border-violet-400/10 bg-violet-400/[.025] p-3 text-xs transition hover:bg-violet-400/[.05]"
                href={`/admin/reviews/${review.id}`}
                key={review.id}
              >
                <div className="flex justify-between gap-2">
                  <strong className="text-violet-200">
                    Review {review.id.slice(0, 8)}
                  </strong>
                  <span className="text-zinc-500">{review.status}</span>
                </div>
                <p className="mt-1 text-zinc-600">
                  Risk {review.riskScore} ·{" "}
                  {review.riskFamilies.join(", ") || "No family"}
                </p>
              </Link>
            ))}
            {!user.riskSignals.length && !user.reviewTargets.length ? (
              <p className="py-8 text-center text-sm text-zinc-600">
                No active risk signal or duplicate review.
              </p>
            ) : null}
          </div>
        </Section>

        <Section title="Ticket history">
          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {user.supportTickets.map((ticket) => (
              <Link
                className="block rounded-xl border border-white/7 bg-black/25 p-3 text-xs transition hover:bg-white/[.03]"
                href={`/admin/support/${ticket.id}`}
                key={ticket.id}
              >
                <div className="flex justify-between gap-2">
                  <strong className="text-zinc-200">{ticket.reference}</strong>
                  <span className="text-zinc-500">{ticket.status}</span>
                </div>
                <p className="mt-2 text-zinc-400">{ticket.subject}</p>
                <p className="mt-1 text-zinc-700">
                  {ticket.severity} · {timestamp(ticket.updatedAt)}
                </p>
              </Link>
            ))}
            {!user.supportTickets.length ? (
              <p className="py-8 text-center text-sm text-zinc-600">
                No support history.
              </p>
            ) : null}
          </div>
        </Section>
      </section>

      <Section
        detail="Sensitive metadata is redacted before leaving the server."
        title="Audit and administrative activity"
      >
        <div className="max-h-[560px] space-y-3 overflow-y-auto pr-1">
          {user.auditLogs.map((entry) => (
            <article
              className="rounded-xl border border-white/7 bg-black/25 p-3 text-xs"
              key={entry.id.toString()}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileClock aria-hidden className="size-3.5 text-zinc-500" />
                  <strong className="text-zinc-200">{entry.event}</strong>
                  <Badge className="border-white/7 bg-white/[.025] text-zinc-500">
                    {entry.outcome}
                  </Badge>
                </div>
                <span className="font-mono text-[10px] text-zinc-700">
                  #{entry.id.toString()} · {timestamp(entry.createdAt)}
                </span>
              </div>
              <pre className="mt-3 max-h-44 overflow-auto rounded-lg border border-white/5 bg-black/35 p-3 text-[10px] leading-relaxed text-zinc-600">
                {JSON.stringify(entry.metadata, null, 2)}
              </pre>
            </article>
          ))}
        </div>
      </Section>
    </div>
  );
}
