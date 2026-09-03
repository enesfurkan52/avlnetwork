"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

type Metadata = {
  tags: readonly { id: string; name: string; color: string }[];
  macros: readonly { id: string; title: string; body: string }[];
  assignees: readonly {
    id: string;
    role: string;
    profile: { displayName: string; pilotNumber: number } | null;
  }[];
};

type Ticket = {
  id: string;
  reference: string;
  requesterEmail: string;
  subject: string;
  severity: string;
  status: string;
  revision: number;
  createdAt: string | Date;
  firstResponseDueAt: string | Date | null;
  resolutionDueAt: string | Date | null;
  assignedToId: string | null;
  assignedTo: {
    id: string;
    profile: { displayName: string; pilotNumber: number } | null;
  } | null;
  tags: readonly { tag: { id: string; name: string; color: string } }[];
  _count: { messages: number; events: number };
};

async function jsonRequest<T>(
  path: string,
  init: RequestInit,
  fallback: string,
): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const result = (await response.json().catch(() => null)) as
    T | { detail?: string } | null;
  if (!response.ok)
    throw new Error(
      result &&
        typeof result === "object" &&
        "detail" in result &&
        typeof result.detail === "string"
        ? result.detail
        : fallback,
    );
  return result as T;
}

function statusInput(status: string) {
  return status
    .toLowerCase()
    .replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

export function AdminSupport({
  tickets,
  metadata,
  nextCursor,
  generatedAtMs,
}: {
  tickets: readonly Ticket[];
  metadata: Metadata;
  nextCursor: string | null;
  generatedAtMs: number;
}) {
  const router = useRouter();
  const t = useTranslations("AdminOperations.support");
  const [busy, setBusy] = useState<string | null>(null);
  const [replyByTicket, setReplyByTicket] = useState<Record<string, string>>(
    {},
  );
  const [visibleTickets, setVisibleTickets] =
    useState<readonly Ticket[]>(tickets);
  const [cursor, setCursor] = useState(nextCursor);
  const [queueQuery, setQueueQuery] = useState({
    search: "",
    status: "",
    severity: "",
  });

  async function loadQueue(reset: boolean) {
    setBusy("queue");
    try {
      const parameters = new URLSearchParams({ pageSize: "50" });
      if (!reset && cursor) parameters.set("cursor", cursor);
      if (queueQuery.search.trim())
        parameters.set("search", queueQuery.search.trim());
      if (queueQuery.status) parameters.set("status", queueQuery.status);
      if (queueQuery.severity) parameters.set("severity", queueQuery.severity);
      const page = await jsonRequest<{
        items: Ticket[];
        nextCursor: string | null;
      }>(
        `/api/v1/admin/support?${parameters}`,
        { method: "GET" },
        t("queueLoadingFailed"),
      );
      setVisibleTickets((current) =>
        reset ? page.items : [...current, ...page.items],
      );
      setCursor(page.nextCursor);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("queueLoadingFailed"),
      );
    } finally {
      setBusy(null);
    }
  }

  async function run(ticketId: string, task: () => Promise<unknown>) {
    setBusy(ticketId);
    try {
      await task();
      toast.success(t("operationCompleted"));
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("operationFailed"),
      );
    } finally {
      setBusy(null);
    }
  }

  async function updateTicket(
    event: FormEvent<HTMLFormElement>,
    ticket: Ticket,
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const assignee = String(form.get("assignedToId") ?? "unchanged");
    await run(ticket.id, () =>
      jsonRequest(
        `/api/v1/admin/support/${ticket.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: form.get("status"),
            priority: form.get("priority"),
            ...(assignee === "unchanged"
              ? {}
              : { assignedToId: assignee === "unassigned" ? null : assignee }),
            internalNote:
              String(form.get("internalNote") ?? "").trim() || undefined,
            revision: ticket.revision,
          }),
        },
        t("operationFailed"),
      ),
    );
  }

  async function sendReply(ticket: Ticket) {
    const body = replyByTicket[ticket.id]?.trim();
    if (!body) return toast.error(t("writeReplyFirst"));
    await run(ticket.id, async () => {
      const form = new FormData();
      form.set("body", body);
      const response = await fetch(`/api/v1/support/tickets/${ticket.id}`, {
        method: "POST",
        credentials: "same-origin",
        body: form,
      });
      if (!response.ok) {
        const problem = (await response.json().catch(() => null)) as {
          detail?: string;
        } | null;
        throw new Error(problem?.detail ?? t("replyFailed"));
      }
      setReplyByTicket((current) => ({ ...current, [ticket.id]: "" }));
    });
  }

  async function createMetadata(
    event: FormEvent<HTMLFormElement>,
    kind: "tag" | "macro",
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(`metadata-${kind}`);
    try {
      await jsonRequest(
        `/api/v1/admin/support/meta?kind=${kind}`,
        {
          method: "POST",
          body: JSON.stringify(
            kind === "tag"
              ? {
                  name: String(form.get("name") ?? "").trim(),
                  color: String(form.get("color") ?? "").trim(),
                }
              : {
                  title: String(form.get("title") ?? "").trim(),
                  body: String(form.get("body") ?? "").trim(),
                },
          ),
        },
        t("metadataFailed"),
      );
      toast.success(kind === "tag" ? t("tagCreated") : t("macroCreated"));
      event.currentTarget.reset();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("metadataFailed"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <p className="text-primary text-xs font-semibold tracking-[.16em] uppercase">
          {t("eyebrow")}
        </p>
        <h1 className="mt-2 text-3xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground mt-2">{t("description")}</p>
      </header>

      <Card>
        <CardContent className="p-4">
          <form
            className="grid gap-3 sm:grid-cols-[1fr_12rem_12rem_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              void loadQueue(true);
            }}
          >
            <Input
              aria-label={t("searchLabel")}
              maxLength={120}
              onChange={(event) =>
                setQueueQuery((current) => ({
                  ...current,
                  search: event.target.value,
                }))
              }
              placeholder={t("searchPlaceholder")}
              value={queueQuery.search}
            />
            <select
              aria-label={t("statusFilter")}
              className="border-input bg-background h-9 rounded-md border px-3 text-sm"
              onChange={(event) =>
                setQueueQuery((current) => ({
                  ...current,
                  status: event.target.value,
                }))
              }
              value={queueQuery.status}
            >
              <option value="">{t("allStatuses")}</option>
              {[
                "OPEN",
                "IN_PROGRESS",
                "WAITING_USER",
                "WAITING_STAFF",
                "RESOLVED",
                "CLOSED",
                "MERGED",
              ].map((value) => (
                <option key={value} value={value}>
                  {value.replaceAll("_", " ")}
                </option>
              ))}
            </select>
            <select
              aria-label={t("severityFilter")}
              className="border-input bg-background h-9 rounded-md border px-3 text-sm"
              onChange={(event) =>
                setQueueQuery((current) => ({
                  ...current,
                  severity: event.target.value,
                }))
              }
              value={queueQuery.severity}
            >
              <option value="">{t("allSeverities")}</option>
              {["LOW", "NORMAL", "HIGH"].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <Button disabled={busy === "queue"} type="submit">
              {t("filter")}
            </Button>
          </form>
        </CardContent>
      </Card>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("createTag")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-wrap gap-3"
              onSubmit={(event) => void createMetadata(event, "tag")}
            >
              <Input
                className="min-w-48 flex-1"
                maxLength={40}
                name="name"
                placeholder={t("tagName")}
                required
              />
              <Input
                aria-label={t("tagColor")}
                className="w-20"
                defaultValue="#2f8cff"
                name="color"
                type="color"
              />
              <Button disabled={busy === "metadata-tag"} type="submit">
                {t("create")}
              </Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("createMacro")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-3"
              onSubmit={(event) => void createMetadata(event, "macro")}
            >
              <Input
                maxLength={80}
                name="title"
                placeholder={t("macroTitle")}
                required
              />
              <Textarea
                maxLength={4000}
                name="body"
                placeholder={t("macroBody")}
                required
              />
              <Button disabled={busy === "metadata-macro"} type="submit">
                {t("createMacroAction")}
              </Button>
            </form>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4">
        {visibleTickets.map((ticket) => {
          const overdue =
            ticket.resolutionDueAt &&
            new Date(ticket.resolutionDueAt).getTime() < generatedAtMs &&
            !["RESOLVED", "CLOSED", "MERGED"].includes(ticket.status);
          const currentTagIds = new Set(ticket.tags.map(({ tag }) => tag.id));
          return (
            <Card key={ticket.id}>
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle>
                    {ticket.reference} · {ticket.subject}
                  </CardTitle>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {ticket.requesterEmail} ·{" "}
                    {t("messageCount", { count: ticket._count.messages })} ·{" "}
                    {t("eventCount", { count: ticket._count.events })}
                  </p>
                </div>
                <div className="flex gap-2">
                  {overdue ? (
                    <Badge variant="destructive">{t("slaOverdue")}</Badge>
                  ) : null}
                  <Badge variant="outline">
                    {ticket.status.replaceAll("_", " ")}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex flex-wrap gap-2">
                  {ticket.tags.map(({ tag }) => (
                    <button
                      className="rounded-full border px-3 py-1 text-xs"
                      key={tag.id}
                      onClick={() =>
                        void run(ticket.id, () =>
                          jsonRequest(
                            `/api/v1/admin/support/${ticket.id}/tags`,
                            {
                              method: "POST",
                              body: JSON.stringify({
                                tagId: tag.id,
                                action: "remove",
                                revision: ticket.revision,
                              }),
                            },
                            t("operationFailed"),
                          ),
                        )
                      }
                      style={{ borderColor: tag.color }}
                      type="button"
                    >
                      {tag.name} ×
                    </button>
                  ))}
                  {metadata.tags
                    .filter((tag) => !currentTagIds.has(tag.id))
                    .slice(0, 8)
                    .map((tag) => (
                      <button
                        className="text-muted-foreground rounded-full border border-dashed px-3 py-1 text-xs"
                        key={tag.id}
                        onClick={() =>
                          void run(ticket.id, () =>
                            jsonRequest(
                              `/api/v1/admin/support/${ticket.id}/tags`,
                              {
                                method: "POST",
                                body: JSON.stringify({
                                  tagId: tag.id,
                                  action: "add",
                                  revision: ticket.revision,
                                }),
                              },
                              t("operationFailed"),
                            ),
                          )
                        }
                        type="button"
                      >
                        + {tag.name}
                      </button>
                    ))}
                </div>

                <form
                  className="grid gap-3 lg:grid-cols-4"
                  onSubmit={(event) => void updateTicket(event, ticket)}
                >
                  <div>
                    <Label>{t("status")}</Label>
                    <Select
                      defaultValue={statusInput(ticket.status)}
                      name="status"
                    >
                      <SelectTrigger className="mt-2">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[
                          "open",
                          "inProgress",
                          "waitingUser",
                          "waitingStaff",
                          "resolved",
                          "closed",
                        ].map((value) => (
                          <SelectItem key={value} value={value}>
                            {value}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>{t("severity")}</Label>
                    <Select
                      defaultValue={ticket.severity.toLowerCase()}
                      name="priority"
                    >
                      <SelectTrigger className="mt-2">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {["low", "normal", "high"].map((value) => (
                          <SelectItem key={value} value={value}>
                            {value}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>{t("assignee")}</Label>
                    <Select defaultValue="unchanged" name="assignedToId">
                      <SelectTrigger className="mt-2">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unchanged">
                          {ticket.assignedTo?.profile?.displayName ??
                            t("keepCurrent")}
                        </SelectItem>
                        <SelectItem value="unassigned">
                          {t("unassigned")}
                        </SelectItem>
                        {metadata.assignees.map((assignee) => (
                          <SelectItem key={assignee.id} value={assignee.id}>
                            AVL{assignee.profile?.pilotNumber ?? "—"} ·{" "}
                            {assignee.profile?.displayName ?? assignee.role}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor={`note-${ticket.id}`}>
                      {t("internalNote")}
                    </Label>
                    <Input
                      id={`note-${ticket.id}`}
                      maxLength={4000}
                      name="internalNote"
                      placeholder={t("internalNotePlaceholder")}
                    />
                  </div>
                  <Button disabled={busy === ticket.id} type="submit">
                    {t("saveTicket")}
                  </Button>
                </form>

                <div className="grid gap-3 lg:grid-cols-[15rem_1fr_auto]">
                  <Select
                    onValueChange={(macroId) => {
                      const macro = metadata.macros.find(
                        ({ id }) => id === macroId,
                      );
                      if (macro)
                        setReplyByTicket((current) => ({
                          ...current,
                          [ticket.id]: macro.body,
                        }));
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("insertMacro")} />
                    </SelectTrigger>
                    <SelectContent>
                      {metadata.macros.map((macro) => (
                        <SelectItem key={macro.id} value={macro.id}>
                          {macro.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Textarea
                    aria-label={t("replyAria", {
                      reference: ticket.reference,
                    })}
                    maxLength={8000}
                    onChange={(event) =>
                      setReplyByTicket((current) => ({
                        ...current,
                        [ticket.id]: event.target.value,
                      }))
                    }
                    placeholder={t("replyPlaceholder")}
                    value={replyByTicket[ticket.id] ?? ""}
                  />
                  <Button
                    disabled={busy === ticket.id}
                    onClick={() => void sendReply(ticket)}
                    type="button"
                  >
                    {t("sendReply")}
                  </Button>
                </div>

                <div className="grid gap-3 lg:grid-cols-[1fr_1fr_auto]">
                  <Input
                    id={`merge-target-${ticket.id}`}
                    placeholder={t("targetUuid")}
                  />
                  <Input
                    id={`merge-reason-${ticket.id}`}
                    placeholder={t("mergeReason")}
                  />
                  <Button
                    disabled={busy === ticket.id}
                    onClick={() => {
                      const target = (
                        document.getElementById(
                          `merge-target-${ticket.id}`,
                        ) as HTMLInputElement | null
                      )?.value.trim();
                      const reason = (
                        document.getElementById(
                          `merge-reason-${ticket.id}`,
                        ) as HTMLInputElement | null
                      )?.value.trim();
                      if (!target || !reason)
                        return toast.error(t("mergeRequired"));
                      void run(ticket.id, () =>
                        jsonRequest(
                          `/api/v1/admin/support/${ticket.id}/merge`,
                          {
                            method: "POST",
                            body: JSON.stringify({
                              targetTicketId: target,
                              reason,
                              revision: ticket.revision,
                            }),
                          },
                          t("operationFailed"),
                        ),
                      );
                    }}
                    type="button"
                    variant="outline"
                  >
                    {t("mergeDuplicate")}
                  </Button>
                </div>
                <Button asChild size="sm" variant="link">
                  <Link href={`/support/tickets/${ticket.id}`}>
                    {t("openConversation")}
                  </Link>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </section>
      {cursor ? (
        <div className="flex justify-center">
          <Button
            disabled={busy === "queue"}
            onClick={() => void loadQueue(false)}
            variant="outline"
          >
            {t("loadMore")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
