"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMessageCopy } from "@/i18n/message-copy";

import {
  StructuredContentEditor,
  type StructuredBlock,
} from "./structured-content-editor";

type PageRecord = {
  id: string;
  slug: string;
  title: string;
  status: string;
  revision: number;
  translationStatus: string;
  sourceLocale: string;
  translations: unknown;
  content: unknown;
};
type ContentRevision = {
  id: string;
  revision: number;
  action: string;
  createdAt: string;
};

function contentValue(content: unknown): StructuredBlock[] {
  return Array.isArray(content)
    ? (content as StructuredBlock[])
    : [{ paragraphs: ["Replace this paragraph with verified content."] }];
}

async function request(path: string, init: RequestInit) {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json" },
  });
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as {
      detail?: string;
    } | null;
    throw new Error(problem?.detail ?? "The documentation action failed.");
  }
  return response.json();
}

export function AdminDocumentation({ pages }: { pages: PageRecord[] }) {
  const locale = useLocale() === "tr" ? "tr" : "en";
  const l = useMessageCopy();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [history, setHistory] = useState<ContentRevision[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [translationEditingId, setTranslationEditingId] = useState<
    string | null
  >(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    try {
      await request("/api/v1/admin/documentation", {
        method: "POST",
        body: JSON.stringify({
          slug: String(data.get("slug") ?? ""),
          title: String(data.get("title") ?? ""),
          sourceLocale: locale,
          content: JSON.parse(String(data.get("content") ?? "[]")),
        }),
      });
      toast.success("Documentation draft created.");
      form.reset();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Creation failed.");
    } finally {
      setPending(false);
    }
  }
  async function action(page: PageRecord, value: string) {
    setPending(true);
    try {
      await request(`/api/v1/admin/documentation/${page.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: value, revision: page.revision }),
      });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action failed.");
    } finally {
      setPending(false);
    }
  }
  async function loadHistory(page: PageRecord) {
    if (historyId === page.id) {
      setHistoryId(null);
      setHistory([]);
      return;
    }
    setPending(true);
    try {
      const revisions = (await request(
        `/api/v1/admin/revisions/documentation/${page.id}`,
        { method: "GET" },
      )) as ContentRevision[];
      setHistoryId(page.id);
      setHistory(revisions);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "History could not be loaded.",
      );
    } finally {
      setPending(false);
    }
  }
  async function rollback(page: PageRecord, revision: number) {
    setPending(true);
    try {
      await request(`/api/v1/admin/revisions/documentation/${page.id}`, {
        method: "POST",
        body: JSON.stringify({
          revision,
          expectedRevision: page.revision,
        }),
      });
      toast.success(`Revision ${revision} restored as a new draft.`);
      setHistoryId(null);
      setHistory([]);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Rollback failed.");
    } finally {
      setPending(false);
    }
  }
  async function update(event: FormEvent<HTMLFormElement>, page: PageRecord) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    try {
      await request(`/api/v1/admin/documentation/${page.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          revision: page.revision,
          slug: String(data.get("slug") ?? "").trim(),
          title: String(data.get("title") ?? "").trim(),
          content: JSON.parse(String(data.get("content") ?? "[]")),
        }),
      });
      toast.success("Documentation saved as a new draft revision.");
      setEditingId(null);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed.");
    } finally {
      setPending(false);
    }
  }
  async function saveTranslation(
    event: FormEvent<HTMLFormElement>,
    page: PageRecord,
  ) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    try {
      await request(`/api/v1/admin/documentation/${page.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "saveTranslation",
          revision: page.revision,
          locale: String(data.get("locale") ?? ""),
          title: String(data.get("title") ?? "").trim(),
          content: JSON.parse(String(data.get("content") ?? "[]")),
        }),
      });
      toast.success("Manual translation saved as a draft.");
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
  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-semibold">{l("Documentation")}</h1>
        <p className="text-muted-foreground mt-2">
          {l(
            "Draft, translate, approve and publish safe structured documentation.",
          )}
        </p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>{l("Create page draft")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4 md:grid-cols-2" onSubmit={submit}>
            <div>
              <Label htmlFor="doc-slug">Slug</Label>
              <Input className="mt-2" id="doc-slug" name="slug" required />
            </div>
            <div>
              <Label htmlFor="doc-title">Title</Label>
              <Input className="mt-2" id="doc-title" name="title" required />
            </div>
            <StructuredContentEditor name="content" />
            <Button disabled={pending} type="submit">
              {l("Create draft")}
            </Button>
          </form>
        </CardContent>
      </Card>
      <div className="grid gap-4">
        {pages.map((page) => (
          <Card key={page.id}>
            <CardContent className="p-5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="mr-auto">
                  <h2 className="font-semibold">{page.title}</h2>
                  <p className="text-muted-foreground font-mono text-xs">
                    {page.slug}
                  </p>
                </div>
                <Badge variant="outline">{page.status}</Badge>
                {page.status !== "ARCHIVED" ? (
                  <>
                    <Button
                      disabled={pending}
                      onClick={() =>
                        setEditingId(editingId === page.id ? null : page.id)
                      }
                      size="sm"
                      variant="outline"
                    >
                      {editingId === page.id ? l("Close editor") : l("Edit")}
                    </Button>
                    <Button
                      disabled={pending}
                      onClick={() =>
                        setTranslationEditingId(
                          translationEditingId === page.id ? null : page.id,
                        )
                      }
                      size="sm"
                      variant="outline"
                    >
                      {translationEditingId === page.id
                        ? l("Close translation editor")
                        : l("Edit translation")}
                    </Button>
                    <Button
                      disabled={
                        pending || page.translationStatus !== "GENERATED"
                      }
                      onClick={() => action(page, "approveTranslation")}
                      size="sm"
                      variant="outline"
                    >
                      {l("Approve")}
                    </Button>
                    <Button
                      disabled={pending}
                      onClick={() => action(page, "publish")}
                      size="sm"
                    >
                      {l("Publish")}
                    </Button>
                    <Button
                      disabled={pending}
                      onClick={() => action(page, "archive")}
                      size="sm"
                      variant="outline"
                    >
                      {l("Archive")}
                    </Button>
                  </>
                ) : null}
                <Button
                  disabled={pending}
                  onClick={() => loadHistory(page)}
                  size="sm"
                  variant="outline"
                >
                  {historyId === page.id
                    ? l("Hide history")
                    : l("Revision history")}
                </Button>
              </div>
              {editingId === page.id ? (
                <form
                  className="border-border mt-5 grid gap-4 border-t pt-5 md:grid-cols-2"
                  onSubmit={(event) => update(event, page)}
                >
                  <div>
                    <Label htmlFor={`doc-slug-${page.id}`}>Slug</Label>
                    <Input
                      className="mt-2"
                      defaultValue={page.slug}
                      id={`doc-slug-${page.id}`}
                      name="slug"
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor={`doc-title-${page.id}`}>Title</Label>
                    <Input
                      className="mt-2"
                      defaultValue={page.title}
                      id={`doc-title-${page.id}`}
                      name="title"
                      required
                    />
                  </div>
                  <StructuredContentEditor
                    initialValue={contentValue(page.content)}
                    name="content"
                  />
                  <div className="md:col-span-2">
                    <Button disabled={pending} type="submit">
                      {l("Save as new revision")}
                    </Button>
                  </div>
                </form>
              ) : null}
              {translationEditingId === page.id ? (
                <form
                  className="border-border mt-5 grid gap-4 border-t pt-5 md:grid-cols-2"
                  onSubmit={(event) => saveTranslation(event, page)}
                >
                  {(() => {
                    const targetLocale =
                      page.sourceLocale === "tr" ? "en" : "tr";
                    const translations =
                      page.translations &&
                      typeof page.translations === "object" &&
                      !Array.isArray(page.translations)
                        ? (page.translations as Record<string, unknown>)
                        : {};
                    const translated =
                      translations[targetLocale] &&
                      typeof translations[targetLocale] === "object" &&
                      !Array.isArray(translations[targetLocale])
                        ? (translations[targetLocale] as Record<
                            string,
                            unknown
                          >)
                        : {};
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
                        <div>
                          <Label htmlFor={`doc-translation-${page.id}`}>
                            Translated title
                          </Label>
                          <Input
                            className="mt-2"
                            defaultValue={String(translated.title ?? "")}
                            id={`doc-translation-${page.id}`}
                            name="title"
                            required
                          />
                        </div>
                        <StructuredContentEditor
                          initialValue={contentValue(translated.content)}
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
              {historyId === page.id ? (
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
                        <span className="font-mono">r{revision.revision}</span>
                        <Badge variant="outline">{revision.action}</Badge>
                        <span className="text-muted-foreground">
                          {new Date(revision.createdAt).toLocaleString()}
                        </span>
                        {revision.revision < page.revision ? (
                          <Button
                            className="ml-auto"
                            disabled={pending}
                            onClick={() => rollback(page, revision.revision)}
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
        ))}
      </div>
    </div>
  );
}
