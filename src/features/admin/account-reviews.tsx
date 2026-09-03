"use client";

import {
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Decision =
  "clearAndActivate" | "replaceExistingAccount" | "rejectApplication";

type ReviewCase = {
  id: string;
  revision: number;
  riskScore: number;
  riskFamilies: string[];
  openedAt: string | Date;
  expiresAt: string | Date;
  application: {
    email: string;
    displayName: string;
    countryCode: string;
    status: string;
    emailVerifiedAt: string | Date | null;
    createdAt: string | Date;
  };
  matches: Array<{
    id: string;
    type: string;
    family: string;
    confidence: number;
    summary: string;
    observedFrom: string | Date;
    observedTo: string | Date;
    matchedUser: {
      id: string;
      status: string;
      profile: { pilotNumber: number; displayName: string } | null;
    } | null;
  }>;
  recommendations: Array<{
    revision: number;
    decision: string;
    targetUserId: string | null;
    reason: string;
    createdAt: string | Date;
    createdBy: { profile: { displayName: string } | null };
  }>;
  approvals: Array<{
    revision: number;
    decision: string;
    targetUserId: string | null;
    createdAt: string | Date;
    approvedBy: { profile: { displayName: string } | null };
  }>;
};

type PendingBreakGlass = {
  id: string;
  caseId: string;
  revision: number;
  decision: string;
  status: string;
  activatedAt: string | Date;
  reviewDueAt: string | Date;
  activatedBy: { profile: { displayName: string } | null };
};

async function requestJson<T>(url: string, body: object): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as {
      detail?: string;
    } | null;
    throw new Error(problem?.detail ?? "The secure admin action failed.");
  }
  return (await response.json()) as T;
}

function ReviewCard({ review }: { review: ReviewCase }) {
  const latest = review.recommendations[0];
  const [decision, setDecision] = useState<Decision>(
    latest?.decision === "REPLACE_EXISTING_ACCOUNT"
      ? "replaceExistingAccount"
      : latest?.decision === "REJECT_APPLICATION"
        ? "rejectApplication"
        : "clearAndActivate",
  );
  const [targetUserId, setTargetUserId] = useState(latest?.targetUserId ?? "");
  const [reason, setReason] = useState(latest?.reason ?? "");
  const [busy, setBusy] = useState(false);
  const action = {
    revision: latest?.revision ?? review.revision,
    decision,
    targetUserId:
      decision === "replaceExistingAccount" ? targetUserId || null : null,
  };

  async function recommend() {
    setBusy(true);
    try {
      await requestJson(`/api/v1/admin/reviews/${review.id}/recommendation`, {
        decision,
        targetUserId:
          decision === "replaceExistingAccount" ? targetUserId || null : null,
        reason,
      });
      toast.success(
        "Recommendation recorded; previous approvals are now stale.",
      );
      window.location.reload();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Recommendation failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    setBusy(true);
    try {
      const challenge = await requestJson<{
        flowId: string;
        options: Parameters<typeof startAuthentication>[0]["optionsJSON"];
      }>(`/api/v1/admin/reviews/${review.id}/approval/challenge`, action);
      const response = await startAuthentication({
        optionsJSON: challenge.options,
      });
      const result = await requestJson<{
        applied: boolean;
        approvalCount: number;
      }>(`/api/v1/admin/reviews/${review.id}/approval`, {
        ...action,
        flowId: challenge.flowId,
        response,
      });
      toast.success(
        result.applied
          ? "The two-person decision was applied atomically."
          : `Approval ${result.approvalCount} of 2 recorded.`,
      );
      window.location.reload();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Passkey approval failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  const matchedUsers = review.matches
    .map((match) => match.matchedUser)
    .filter((user): user is NonNullable<typeof user> => Boolean(user));
  return (
    <section className="bg-card border-border space-y-5 rounded-xl border p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-muted-foreground text-xs tracking-wider uppercase">
            Risk {review.riskScore} · {review.riskFamilies.join(" / ")}
          </p>
          <h2 className="mt-1 text-lg font-semibold">
            {review.application.displayName}
          </h2>
          <p className="text-muted-foreground text-sm">
            {review.application.email}
          </p>
        </div>
        <p className="text-muted-foreground text-xs">
          Revision {review.revision} · {review.application.status}
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {review.matches.map((match) => (
          <div className="border-border rounded-lg border p-3" key={match.id}>
            <p className="text-sm font-semibold">
              {match.type.replaceAll("_", " ")} · confidence {match.confidence}%
            </p>
            <p className="text-muted-foreground mt-1 text-xs">
              {match.summary}
            </p>
            {match.matchedUser?.profile ? (
              <p className="mt-2 text-xs">
                Related account AVL{match.matchedUser.profile.pilotNumber} ·{" "}
                {match.matchedUser.status}
              </p>
            ) : null}
          </div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <Label>Decision</Label>
          <Select
            onValueChange={(value) => setDecision(value as Decision)}
            value={decision}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="clearAndActivate">
                Clear and activate
              </SelectItem>
              <SelectItem value="replaceExistingAccount">
                Confirmed duplicate
              </SelectItem>
              <SelectItem value="rejectApplication">
                Reject application
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Evidence-linked target</Label>
          <Select
            disabled={decision !== "replaceExistingAccount"}
            onValueChange={setTargetUserId}
            value={targetUserId}
          >
            <SelectTrigger className="mt-2">
              <SelectValue placeholder="Select account" />
            </SelectTrigger>
            <SelectContent>
              {matchedUsers.map((user) => (
                <SelectItem key={user.id} value={user.id}>
                  AVL{user.profile?.pilotNumber ?? "—"} ·{" "}
                  {user.profile?.displayName ?? "Account"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor={`reason-${review.id}`}>Investigation reason</Label>
          <Input
            className="mt-2"
            id={`reason-${review.id}`}
            maxLength={1000}
            onChange={(event) => setReason(event.target.value)}
            value={reason}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy || reason.trim().length < 20}
          onClick={() => void recommend()}
        >
          Record recommendation
        </Button>
        <Button
          disabled={busy || !latest}
          onClick={() => void approve()}
          variant="outline"
        >
          Approve current revision with passkey
        </Button>
        <span className="text-muted-foreground self-center text-xs">
          {
            review.approvals.filter(
              (approval) => approval.revision === review.revision,
            ).length
          }{" "}
          / 2 approvals
        </span>
      </div>
    </section>
  );
}

export function AccountReviews({
  initialCases,
  pendingBreakGlass,
}: {
  initialCases: ReviewCase[];
  pendingBreakGlass: PendingBreakGlass[];
}) {
  const [enrolling, setEnrolling] = useState(false);
  async function enrollPasskey() {
    setEnrolling(true);
    try {
      const challenge = await requestJson<{
        flowId: string;
        options: Parameters<typeof startRegistration>[0]["optionsJSON"];
      }>("/api/v1/admin/passkeys/registration/challenge", {});
      const response = await startRegistration({
        optionsJSON: challenge.options,
      });
      await requestJson("/api/v1/admin/passkeys/registration/verify", {
        flowId: challenge.flowId,
        label: "Administration passkey",
        response,
      });
      toast.success("Administration passkey enrolled.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Passkey enrollment failed.",
      );
    } finally {
      setEnrolling(false);
    }
  }
  async function confirmBreakGlass(activationId: string) {
    setEnrolling(true);
    try {
      const challenge = await requestJson<{
        flowId: string;
        options: Parameters<typeof startAuthentication>[0]["optionsJSON"];
      }>("/api/v1/admin/break-glass-reviews/confirmation/challenge", {
        activationId,
      });
      const response = await startAuthentication({
        optionsJSON: challenge.options,
      });
      await requestJson("/api/v1/admin/break-glass-reviews/confirmation", {
        activationId,
        flowId: challenge.flowId,
        response,
      });
      toast.success("Independent break-glass review recorded.");
      window.location.reload();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Break-glass review failed.",
      );
    } finally {
      setEnrolling(false);
    }
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">
            Privacy-preserving account reviews
          </h1>
          <p className="text-muted-foreground mt-2 max-w-3xl">
            Signals are explanatory categories only. Raw IP addresses, device
            identifiers, hardware serials and HMAC digests are never exposed
            here. Final actions need two different eligible administrators and a
            fresh passkey assertion.
          </p>
        </div>
        <Button
          disabled={enrolling}
          onClick={() => void enrollPasskey()}
          variant="outline"
        >
          {enrolling ? "Waiting for passkey…" : "Enroll admin passkey"}
        </Button>
      </div>
      {pendingBreakGlass.length ? (
        <section className="border-destructive/50 bg-destructive/5 space-y-3 rounded-xl border p-5">
          <h2 className="text-lg font-semibold">
            Break-glass actions requiring independent review
          </h2>
          {pendingBreakGlass.map((activation) => (
            <div
              className="border-border flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
              key={activation.id}
            >
              <div>
                <p className="text-sm font-semibold">
                  {activation.decision.replaceAll("_", " ")} ·{" "}
                  {activation.status}
                </p>
                <p className="text-muted-foreground text-xs">
                  Case {activation.caseId} · due{" "}
                  {new Date(activation.reviewDueAt).toLocaleString()}
                </p>
              </div>
              <Button
                disabled={enrolling}
                onClick={() => void confirmBreakGlass(activation.id)}
                variant="destructive"
              >
                Review with passkey
              </Button>
            </div>
          ))}
        </section>
      ) : null}
      {initialCases.length ? (
        <div className="grid gap-5">
          {initialCases.map((review) => (
            <ReviewCard key={review.id} review={review} />
          ))}
        </div>
      ) : (
        <div className="bg-card border-border rounded-xl border p-8 text-center">
          <p className="font-semibold">No open account reviews</p>
          <p className="text-muted-foreground mt-2 text-sm">
            Existing accounts are never automatically locked by background
            matching.
          </p>
        </div>
      )}
    </div>
  );
}
