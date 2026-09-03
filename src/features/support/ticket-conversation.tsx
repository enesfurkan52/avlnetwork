"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type TicketConversationDto = {
  staff: boolean;
  reference: string;
  subject: string;
  status: string;
  messages: readonly {
    id: string;
    body: string;
    internal: boolean;
    createdAt: string;
    attachments: readonly {
      id: string;
      url: string;
      contentType: string;
    }[];
  }[];
};

export function TicketConversation({ ticketId }: { ticketId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const query = useQuery({
    queryKey: ["support", "ticket", ticketId],
    queryFn: async () => {
      const response = await fetch(`/api/v1/support/tickets/${ticketId}`, {
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error("The ticket could not be loaded.");
      return (await response.json()) as TicketConversationDto;
    },
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const files = data
      .getAll("images")
      .filter(
        (value): value is File => value instanceof File && value.size > 0,
      );
    if (files.some((file) => file.size > 1024 * 1024)) {
      toast.error("Each image must be 1 MB or smaller.");
      return;
    }
    if (files.length > 3) {
      toast.error("Attach no more than three images to one message.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch(`/api/v1/support/tickets/${ticketId}`, {
        method: "POST",
        credentials: "same-origin",
        body: data,
      });
      if (!response.ok) {
        const problem = (await response.json().catch(() => null)) as {
          detail?: string;
        } | null;
        throw new Error(problem?.detail ?? "The reply could not be sent.");
      }
      form.reset();
      await query.refetch();
      toast.success("Reply sent.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Reply failed.");
    } finally {
      setPending(false);
    }
  }

  if (query.isPending) return <p>Loading ticket…</p>;
  if (query.isError || !query.data)
    return <p className="text-destructive">The ticket could not be loaded.</p>;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-primary font-mono text-sm">{query.data.reference}</p>
        <h1 className="mt-2 text-3xl font-semibold">{query.data.subject}</h1>
        <p className="text-muted-foreground mt-2">
          Status: {query.data.status}
        </p>
      </header>
      <div className="space-y-3">
        {query.data.messages.map((message) => (
          <Card key={message.id}>
            <CardContent className="space-y-3 p-5">
              <p className="whitespace-pre-wrap">{message.body}</p>
              {message.attachments.length ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {message.attachments.map((attachment) => (
                    // The authenticated attachment endpoint returns validated,
                    // re-encoded image content with nosniff headers.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      alt="Ticket attachment"
                      className="max-h-64 w-full rounded-lg object-cover"
                      key={attachment.id}
                      loading="lazy"
                      src={attachment.url}
                    />
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Reply</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={submit}>
            <div>
              <Label htmlFor="ticket-message">Message</Label>
              <Textarea
                className="mt-2 min-h-32"
                id="ticket-message"
                maxLength={8000}
                minLength={1}
                name="body"
                required
              />
            </div>
            {query.data.staff ? (
              <label className="flex items-center gap-2 text-sm">
                <input name="internal" type="checkbox" value="true" />
                Internal staff note (hidden from the pilot)
              </label>
            ) : null}
            <div>
              <Label htmlFor="ticket-images">
                Images (JPEG, PNG, or WebP; max 1 MB each)
              </Label>
              <input
                accept="image/jpeg,image/png,image/webp"
                className="mt-2 block text-sm"
                id="ticket-images"
                multiple
                name="images"
                type="file"
              />
            </div>
            <Button disabled={pending} type="submit">
              {pending ? "Sending…" : "Send reply"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
