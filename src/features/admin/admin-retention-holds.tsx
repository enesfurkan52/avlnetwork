"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Hold = {
  id: string;
  resourceType: string;
  resourceId: string;
  reason: string;
  startsAt: string | Date;
  expiresAt: string | Date;
  releasedAt: string | Date | null;
};

async function request(path: string, init: RequestInit, fallback: string) {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
  });
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as {
      detail?: string;
    } | null;
    throw new Error(problem?.detail ?? fallback);
  }
}

export function AdminRetentionHolds({ holds }: { holds: readonly Hold[] }) {
  const router = useRouter();
  const t = useTranslations("AdminOperations.retention");
  const [pending, setPending] = useState(false);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    try {
      await request(
        "/api/v1/admin/retention-holds",
        {
          method: "POST",
          body: JSON.stringify({
            resourceType: form.get("resourceType"),
            resourceId: String(form.get("resourceId") ?? "").trim(),
            reason: String(form.get("reason") ?? "").trim(),
            expiresAt: new Date(
              String(form.get("expiresAt") ?? ""),
            ).toISOString(),
          }),
        },
        t("operationFailed"),
      );
      toast.success(t("created"));
      event.currentTarget.reset();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("creationFailed"));
    } finally {
      setPending(false);
    }
  }

  async function release(id: string) {
    const reason = window.prompt(t("releasePrompt"));
    if (!reason?.trim()) return;
    setPending(true);
    try {
      await request(
        `/api/v1/admin/retention-holds/${id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: reason.trim() }),
        },
        t("operationFailed"),
      );
      toast.success(t("released"));
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("releaseFailed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground mt-2">{t("description")}</p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>{t("createTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4 md:grid-cols-2" onSubmit={create}>
            <div>
              <Label htmlFor="hold-resource-type">{t("resourceType")}</Label>
              <select
                className="border-input bg-background mt-2 h-9 w-full rounded-md border px-3 text-sm"
                id="hold-resource-type"
                name="resourceType"
              >
                <option value="support_ticket">{t("supportTicket")}</option>
                <option value="ticket_attachment">
                  {t("ticketAttachment")}
                </option>
                <option value="audit">{t("auditRange")}</option>
                <option value="registration_review">
                  {t("registrationReview")}
                </option>
              </select>
            </div>
            <div>
              <Label htmlFor="hold-resource-id">{t("resourceId")}</Label>
              <Input
                className="mt-2"
                id="hold-resource-id"
                maxLength={64}
                name="resourceId"
                required
              />
            </div>
            <div>
              <Label htmlFor="hold-expires">{t("endsAt")}</Label>
              <Input
                className="mt-2"
                id="hold-expires"
                name="expiresAt"
                required
                type="datetime-local"
              />
            </div>
            <div>
              <Label htmlFor="hold-reason">{t("reason")}</Label>
              <Textarea
                className="mt-2"
                id="hold-reason"
                maxLength={500}
                minLength={10}
                name="reason"
                required
              />
            </div>
            <Button disabled={pending} type="submit">
              {t("createAction")}
            </Button>
          </form>
        </CardContent>
      </Card>
      <section className="grid gap-3">
        {holds.map((hold) => (
          <Card key={hold.id}>
            <CardContent className="flex flex-wrap items-center gap-4 p-5">
              <div className="mr-auto">
                <p className="font-semibold">
                  {hold.resourceType} · {hold.resourceId}
                </p>
                <p className="text-muted-foreground mt-1 text-sm">
                  {hold.reason}
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {new Date(hold.startsAt).toLocaleString()} –{" "}
                  {new Date(hold.expiresAt).toLocaleString()}
                </p>
              </div>
              <Badge variant="outline">
                {hold.releasedAt ? t("releasedStatus") : t("activeStatus")}
              </Badge>
              {!hold.releasedAt ? (
                <Button
                  disabled={pending}
                  onClick={() => void release(hold.id)}
                  variant="outline"
                >
                  {t("releaseAction")}
                </Button>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </section>
    </div>
  );
}
