"use client";

import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMessageCopy } from "@/i18n/message-copy";
import { ApiProblemError } from "@/services/api-error";
import {
  StructuredContentEditor,
  type StructuredBlock,
} from "./structured-content-editor";

type Resource = "announcements" | "releases" | "faqs" | "support";
type AdminRecord = Record<string, unknown> & { id: string };
type ContentRevision = {
  id: string;
  revision: number;
  action: string;
  createdAt: string;
};

function statusLabel(record: AdminRecord) {
  return String(record.status ?? "DRAFT").replaceAll("_", " ");
}

function categoryValue(resource: Resource, value: unknown) {
  const category = String(value ?? "");
  if (resource === "announcements") return category.toLowerCase();
  const faqCategories: Record<string, string> = {
    ACCOUNT: "account",
    PILOT_CLIENT: "pilotClient",
    FLIGHT_OPERATIONS: "flightOperations",
    RULES: "rules",
    TECHNICAL: "technical",
  };
  return faqCategories[category] ?? category;
}

function contentValue(value: unknown): StructuredBlock[] {
  const content =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>).content
      : undefined;
  return Array.isArray(content)
    ? (content as StructuredBlock[])
    : [{ paragraphs: ["Replace this paragraph with verified content."] }];
}

function translationValue(record: AdminRecord) {
  const targetLocale = String(record.sourceLocale) === "tr" ? "en" : "tr";
  const translations =
    record.translations &&
    typeof record.translations === "object" &&
    !Array.isArray(record.translations)
      ? (record.translations as Record<string, unknown>)
      : {};
  const translation =
    translations[targetLocale] &&
    typeof translations[targetLocale] === "object" &&
    !Array.isArray(translations[targetLocale])
      ? (translations[targetLocale] as Record<string, unknown>)
      : {};
  return { targetLocale, translation };
}

async function request(path: string, init: RequestInit) {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (!response.ok) throw new ApiProblemError(await response.json());
  return response.json();
}

export function AdminCollection({
  records,
  resource,
  title,
  description,
}: {
  records: readonly AdminRecord[];
  resource: Resource;
  title: string;
  description: string;
}) {
  const router = useRouter();
  const locale = useLocale() === "tr" ? "tr" : "en";
  const l = useMessageCopy();
  const [pending, setPending] = useState(false);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [history, setHistory] = useState<ContentRevision[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [translationEditingId, setTranslationEditingId] = useState<
    string | null
  >(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      const form = new FormData(event.currentTarget);
      const text = (name: string) => String(form.get(name) ?? "").trim();
      let body: Record<string, unknown>;
      if (resource === "announcements")
        body = {
          slug: text("slug"),
          sourceLocale: locale,
          title: text("title"),
          excerpt: text("excerpt"),
          category: text("category"),
          author: "AVL Network Operations",
          featured: false,
          content: JSON.parse(text("content")),
        };
      else if (resource === "faqs")
        body = {
          slug: text("slug"),
          sourceLocale: locale,
          question: text("question"),
          category: text("category"),
          keywords: text("keywords")
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean),
          sortOrder: Number(text("sortOrder") || 0),
          content: JSON.parse(text("content")),
        };
      else {
        const version = text("version");
        body = {
          version,
          minimumSupportedVersion: version,
          fileSizeMb: null,
          downloadUrl: text("downloadUrl") || null,
          changelog: JSON.parse(text("changelog") || "[]"),
          requirements: [],
          installationSteps: [],
          artifacts: JSON.parse(text("artifacts") || "[]"),
        };
      }
      await request(`/api/v1/admin/${resource}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      toast.success(l("Draft created"));
      event.currentTarget.reset();
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "The draft could not be created.",
      );
    } finally {
      setPending(false);
    }
  }

  async function transition(
    record: AdminRecord,
    action: "publish" | "archive",
  ) {
    setPending(true);
    try {
      await request(`/api/v1/admin/${resource}/${record.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action,
          ...(resource === "announcements" || resource === "faqs"
            ? { revision: Number(record.revision) }
            : {}),
        }),
      });
      toast.success(
        action === "publish" ? l("Content published") : l("Content archived"),
      );
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "The action failed.",
      );
    } finally {
      setPending(false);
    }
  }

  async function approveTranslation(record: AdminRecord) {
    setPending(true);
    try {
      await request(`/api/v1/admin/${resource}/${record.id}/translation`, {
        method: "POST",
        body: JSON.stringify({
          action: "approve",
          revision: Number(record.revision),
        }),
      });
      toast.success("Translation approved");
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Translation failed.",
      );
    } finally {
      setPending(false);
    }
  }

  async function saveTranslation(
    event: FormEvent<HTMLFormElement>,
    record: AdminRecord,
  ) {
    event.preventDefault();
    setPending(true);
    try {
      const form = new FormData(event.currentTarget);
      const text = (name: string) => String(form.get(name) ?? "").trim();
      await request(`/api/v1/admin/${resource}/${record.id}/translation`, {
        method: "POST",
        body: JSON.stringify({
          action: "save",
          revision: Number(record.revision),
          locale: text("locale"),
          ...(resource === "announcements"
            ? {
                title: text("title"),
                excerpt: text("excerpt"),
              }
            : {
                question: text("question"),
                keywords: text("keywords")
                  .split(",")
                  .map((value) => value.trim())
                  .filter(Boolean),
              }),
          content: JSON.parse(text("content")),
        }),
      });
      toast.success("Manual translation saved as a draft");
      setTranslationEditingId(null);
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Translation save failed.",
      );
    } finally {
      setPending(false);
    }
  }

  async function loadHistory(record: AdminRecord) {
    if (historyId === record.id) {
      setHistoryId(null);
      setHistory([]);
      return;
    }
    setPending(true);
    try {
      const resourceType =
        resource === "announcements" ? "announcement" : "faq";
      const revisions = (await request(
        `/api/v1/admin/revisions/${resourceType}/${record.id}`,
        { method: "GET" },
      )) as ContentRevision[];
      setHistoryId(record.id);
      setHistory(revisions);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : l("History could not be loaded."),
      );
    } finally {
      setPending(false);
    }
  }

  async function rollback(record: AdminRecord, revision: number) {
    setPending(true);
    try {
      const resourceType =
        resource === "announcements" ? "announcement" : "faq";
      await request(`/api/v1/admin/revisions/${resourceType}/${record.id}`, {
        method: "POST",
        body: JSON.stringify({
          revision,
          expectedRevision: Number(record.revision),
        }),
      });
      toast.success(`Revision ${revision} restored as a new draft.`);
      setHistoryId(null);
      setHistory([]);
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : l("Rollback failed."),
      );
    } finally {
      setPending(false);
    }
  }

  async function updateContent(
    event: FormEvent<HTMLFormElement>,
    record: AdminRecord,
  ) {
    event.preventDefault();
    setPending(true);
    try {
      const form = new FormData(event.currentTarget);
      const text = (name: string) => String(form.get(name) ?? "").trim();
      const body =
        resource === "announcements"
          ? {
              revision: Number(record.revision),
              slug: text("slug"),
              title: text("title"),
              excerpt: text("excerpt"),
              category: text("category"),
              author: text("author"),
              featured: form.get("featured") === "true",
              content: JSON.parse(text("content")),
            }
          : {
              revision: Number(record.revision),
              slug: text("slug"),
              question: text("question"),
              category: text("category"),
              keywords: text("keywords")
                .split(",")
                .map((value) => value.trim())
                .filter(Boolean),
              sortOrder: Number(text("sortOrder") || 0),
              content: JSON.parse(text("content")),
            };
      await request(`/api/v1/admin/${resource}/${record.id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      toast.success("Draft updated");
      setEditingId(null);
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "The update failed.",
      );
    } finally {
      setPending(false);
    }
  }

  async function updateTicket(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    setPending(true);
    try {
      const form = new FormData(event.currentTarget);
      await request(`/api/v1/admin/support/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: form.get("status"),
          priority: form.get("priority"),
          assignToSelf: form.get("assignToSelf") === "true",
          internalNote: String(form.get("internalNote") ?? "").trim() || null,
          revision: Number(form.get("revision")),
        }),
      });
      toast.success("Support ticket updated");
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "The ticket could not be updated.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <p className="text-primary text-xs font-semibold tracking-[.16em] uppercase">
          {l("AVL staff")}
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          {l(title)}
        </h1>
        <p className="text-muted-foreground mt-2 max-w-2xl">{l(description)}</p>
      </header>
      {resource !== "support" ? (
        <Card>
          <CardHeader>
            <CardTitle>{l("Create draft")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4 md:grid-cols-2" onSubmit={submit}>
              {resource === "releases" ? (
                <>
                  <Field label="Version" name="version" placeholder="1.0.0" />
                  <div className="text-muted-foreground flex items-end text-sm">
                    Every published AVLpilot release is mandatory. The minimum
                    supported version will match the release version.
                  </div>
                  <Field
                    className="md:col-span-2"
                    label="Official download URL (optional in draft)"
                    name="downloadUrl"
                  />
                  <JsonField
                    label="Changelog JSON"
                    name="changelog"
                    value={'["Verified change"]'}
                  />
                  <JsonField
                    label="Release artifacts JSON"
                    name="artifacts"
                    value="[]"
                  />
                </>
              ) : (
                <>
                  <Field
                    label="Slug"
                    name="slug"
                    placeholder="descriptive-slug"
                  />
                  <Field
                    label={resource === "faqs" ? "Question" : "Title"}
                    name={resource === "faqs" ? "question" : "title"}
                  />
                  {resource === "announcements" ? (
                    <Field
                      className="md:col-span-2"
                      label="Excerpt"
                      name="excerpt"
                    />
                  ) : null}
                  <SelectField
                    name="category"
                    options={
                      resource === "announcements"
                        ? [
                            "network",
                            "client",
                            "operations",
                            "maintenance",
                            "community",
                          ]
                        : [
                            "account",
                            "pilotClient",
                            "flightOperations",
                            "rules",
                            "technical",
                          ]
                    }
                  />
                  {resource === "faqs" ? (
                    <>
                      <Field
                        label="Keywords (comma separated)"
                        name="keywords"
                      />
                      <Field
                        label="Sort order"
                        name="sortOrder"
                        type="number"
                      />
                    </>
                  ) : null}
                  <StructuredContentEditor name="content" />
                </>
              )}
              <div className="md:col-span-2">
                <Button disabled={pending} type="submit">
                  {l("Create draft")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}
      <section aria-label={`${title} records`} className="grid gap-4">
        {records.length === 0 ? (
          <Card>
            <CardContent className="text-muted-foreground p-6">
              {l("No records yet.")}
            </CardContent>
          </Card>
        ) : (
          records.map((record) => (
            <Card key={record.id}>
              <CardContent className="p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="font-semibold">
                      {String(
                        record.title ??
                          record.question ??
                          record.version ??
                          record.reference ??
                          "Record",
                      )}
                    </h2>
                    <p className="text-muted-foreground mt-1 font-mono text-xs">
                      {String(record.slug ?? record.reference ?? record.id)}
                    </p>
                  </div>
                  <Badge variant="outline">{statusLabel(record)}</Badge>
                </div>
                {resource === "support" ? (
                  <form
                    className="mt-5 grid gap-3 md:grid-cols-[10rem_10rem_1fr_auto]"
                    onSubmit={(event) => updateTicket(event, record.id)}
                  >
                    <input
                      name="revision"
                      type="hidden"
                      value={Number(record.revision ?? 1)}
                    />
                    <SelectField
                      name="status"
                      options={[
                        "open",
                        "inProgress",
                        "waitingUser",
                        "waitingStaff",
                        "resolved",
                        "closed",
                      ]}
                    />
                    <SelectField
                      name="priority"
                      options={["low", "normal", "high"]}
                    />
                    <Field
                      label="Internal note"
                      name="internalNote"
                      required={false}
                    />
                    <label className="flex items-center gap-2 text-sm md:col-span-3">
                      <input name="assignToSelf" type="checkbox" value="true" />
                      {l("Assign this ticket to me")}
                    </label>
                    <Button
                      className="self-end"
                      disabled={pending}
                      type="submit"
                    >
                      {l("Save")}
                    </Button>
                    <a
                      className="text-primary text-sm underline md:col-span-4"
                      href={`/support/tickets/${record.id}`}
                    >
                      {l("Open conversation and attachments")}
                    </a>
                  </form>
                ) : String(record.status) !== "ARCHIVED" ? (
                  <div className="mt-5 flex flex-wrap gap-2">
                    {resource === "announcements" || resource === "faqs" ? (
                      <>
                        <Button
                          disabled={pending}
                          onClick={() =>
                            setEditingId(
                              editingId === record.id ? null : record.id,
                            )
                          }
                          size="sm"
                          variant="outline"
                        >
                          {editingId === record.id
                            ? l("Close editor")
                            : l("Edit")}
                        </Button>
                        <Button
                          disabled={pending}
                          onClick={() =>
                            setTranslationEditingId(
                              translationEditingId === record.id
                                ? null
                                : record.id,
                            )
                          }
                          size="sm"
                          variant="outline"
                        >
                          {translationEditingId === record.id
                            ? l("Close translation editor")
                            : l("Edit translation")}
                        </Button>
                        <Button
                          disabled={
                            pending ||
                            String(record.translationStatus) !== "GENERATED"
                          }
                          onClick={() => approveTranslation(record)}
                          size="sm"
                          variant="outline"
                        >
                          {l("Approve translation")}
                        </Button>
                      </>
                    ) : null}
                    <Button
                      disabled={pending}
                      onClick={() => transition(record, "publish")}
                      size="sm"
                    >
                      {l("Publish")}
                    </Button>
                    <Button
                      disabled={pending}
                      onClick={() => transition(record, "archive")}
                      size="sm"
                      variant="outline"
                    >
                      {l("Archive")}
                    </Button>
                    {resource === "announcements" || resource === "faqs" ? (
                      <Button
                        disabled={pending}
                        onClick={() => loadHistory(record)}
                        size="sm"
                        variant="outline"
                      >
                        {historyId === record.id
                          ? l("Hide history")
                          : l("Revision history")}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                {editingId === record.id &&
                (resource === "announcements" || resource === "faqs") ? (
                  <form
                    className="border-border mt-5 grid gap-4 border-t pt-5 md:grid-cols-2"
                    onSubmit={(event) => updateContent(event, record)}
                  >
                    <Field
                      defaultValue={String(record.slug ?? "")}
                      label="Slug"
                      name="slug"
                    />
                    <Field
                      defaultValue={String(
                        resource === "faqs" ? record.question : record.title,
                      )}
                      label={resource === "faqs" ? "Question" : "Title"}
                      name={resource === "faqs" ? "question" : "title"}
                    />
                    {resource === "announcements" ? (
                      <>
                        <Field
                          className="md:col-span-2"
                          defaultValue={String(record.excerpt ?? "")}
                          label="Excerpt"
                          name="excerpt"
                        />
                        <Field
                          defaultValue={String(
                            record.authorLabel ?? "AVL Network Operations",
                          )}
                          label="Author"
                          name="author"
                        />
                        <label className="flex items-end gap-2 pb-2 text-sm">
                          <input
                            defaultChecked={Boolean(record.featured)}
                            name="featured"
                            type="checkbox"
                            value="true"
                          />
                          {l("Featured announcement")}
                        </label>
                      </>
                    ) : (
                      <>
                        <Field
                          defaultValue={
                            Array.isArray(record.keywords)
                              ? record.keywords.join(", ")
                              : ""
                          }
                          label="Keywords (comma separated)"
                          name="keywords"
                        />
                        <Field
                          defaultValue={String(record.sortOrder ?? 0)}
                          label="Sort order"
                          name="sortOrder"
                          type="number"
                        />
                      </>
                    )}
                    <SelectField
                      defaultValue={categoryValue(resource, record.category)}
                      name="category"
                      options={
                        resource === "announcements"
                          ? [
                              "network",
                              "client",
                              "operations",
                              "maintenance",
                              "community",
                            ]
                          : [
                              "account",
                              "pilotClient",
                              "flightOperations",
                              "rules",
                              "technical",
                            ]
                      }
                    />
                    <StructuredContentEditor
                      initialValue={contentValue(record)}
                      name="content"
                    />
                    <div className="md:col-span-2">
                      <Button disabled={pending} type="submit">
                        {l("Save as new revision")}
                      </Button>
                    </div>
                  </form>
                ) : null}
                {translationEditingId === record.id &&
                (resource === "announcements" || resource === "faqs") ? (
                  <form
                    className="border-border mt-5 grid gap-4 border-t pt-5 md:grid-cols-2"
                    onSubmit={(event) => saveTranslation(event, record)}
                  >
                    {(() => {
                      const { targetLocale, translation } =
                        translationValue(record);
                      return (
                        <>
                          <input
                            name="locale"
                            type="hidden"
                            value={targetLocale}
                          />
                          <div className="md:col-span-2">
                            <p className="font-semibold">
                              {targetLocale.toUpperCase()} manual translation
                            </p>
                            <p className="text-muted-foreground mt-1 text-xs">
                              {l(
                                "Both language versions are required. No machine translation service is called.",
                              )}
                            </p>
                          </div>
                          <Field
                            defaultValue={String(
                              resource === "faqs"
                                ? (translation.question ?? "")
                                : (translation.title ?? ""),
                            )}
                            label={
                              resource === "faqs"
                                ? "Translated question"
                                : "Translated title"
                            }
                            name={resource === "faqs" ? "question" : "title"}
                          />
                          {resource === "announcements" ? (
                            <Field
                              defaultValue={String(translation.excerpt ?? "")}
                              label="Translated excerpt"
                              name="excerpt"
                            />
                          ) : (
                            <Field
                              defaultValue={
                                Array.isArray(translation.keywords)
                                  ? translation.keywords.join(", ")
                                  : ""
                              }
                              label="Translated keywords (comma separated)"
                              name="keywords"
                            />
                          )}
                          <StructuredContentEditor
                            initialValue={contentValue(translation)}
                            name="content"
                          />
                          <div className="md:col-span-2">
                            <Button disabled={pending} type="submit">
                              {l("Save translation draft")}
                            </Button>
                          </div>
                        </>
                      );
                    })()}
                  </form>
                ) : null}
                {String(record.status) === "ARCHIVED" &&
                (resource === "announcements" || resource === "faqs") ? (
                  <div className="mt-5">
                    <Button
                      disabled={pending}
                      onClick={() => loadHistory(record)}
                      size="sm"
                      variant="outline"
                    >
                      {historyId === record.id
                        ? l("Hide history")
                        : l("Revision history")}
                    </Button>
                  </div>
                ) : null}
                {historyId === record.id ? (
                  <div className="border-border mt-5 space-y-2 border-t pt-4">
                    <p className="text-sm font-semibold">
                      {l("Immutable revision history")}
                    </p>
                    {history.length === 0 ? (
                      <p className="text-muted-foreground text-sm">
                        {l("No saved revisions yet.")}
                      </p>
                    ) : (
                      history.map((revision) => (
                        <div
                          className="flex flex-wrap items-center gap-3 text-sm"
                          key={revision.id}
                        >
                          <span className="font-mono">
                            r{revision.revision}
                          </span>
                          <Badge variant="outline">{revision.action}</Badge>
                          <span className="text-muted-foreground">
                            {new Date(revision.createdAt).toLocaleString()}
                          </span>
                          {revision.revision < Number(record.revision) ? (
                            <Button
                              className="ml-auto"
                              disabled={pending}
                              onClick={() =>
                                rollback(record, revision.revision)
                              }
                              size="sm"
                              variant="outline"
                            >
                              {l("Restore as draft")}
                            </Button>
                          ) : null}
                        </div>
                      ))
                    )}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))
        )}
      </section>
    </div>
  );
}

function Field({
  label,
  name,
  className,
  type = "text",
  placeholder,
  required = true,
  defaultValue,
}: {
  label: string;
  name: string;
  className?: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  defaultValue?: string;
}) {
  return (
    <div className={className}>
      <Label htmlFor={`admin-${name}`}>{label}</Label>
      <Input
        className="mt-2"
        defaultValue={defaultValue}
        id={`admin-${name}`}
        name={name}
        placeholder={placeholder}
        required={required}
        type={type}
      />
    </div>
  );
}
function JsonField({
  label,
  name,
  value,
}: {
  label: string;
  name: string;
  value: string;
}) {
  return (
    <div className="md:col-span-2">
      <Label htmlFor={`admin-${name}`}>{label}</Label>
      <Textarea
        className="mt-2 min-h-36 font-mono text-xs"
        defaultValue={value}
        id={`admin-${name}`}
        name={name}
        required
      />
    </div>
  );
}
function SelectField({
  name,
  options,
  defaultValue,
}: {
  name: string;
  options: readonly string[];
  defaultValue?: string;
}) {
  return (
    <div>
      <Label htmlFor={`admin-${name}`}>
        {name === "status" ? "Status" : "Category"}
      </Label>
      <select
        className="border-input bg-background mt-2 h-10 w-full rounded-md border px-3 text-sm"
        id={`admin-${name}`}
        name={name}
        defaultValue={defaultValue}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}
