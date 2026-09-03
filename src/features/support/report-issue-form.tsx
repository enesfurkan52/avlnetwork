"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Send } from "lucide-react";
import * as React from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import type { ReportIssueRequest, SupportTicketDto } from "@/contracts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { LoadingSpinner } from "@/components/ui/loading-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { queryKeys } from "@/lib/query-keys";
import { useMessageCopy } from "@/i18n/message-copy";
import { services } from "@/services";

import { reportIssueSchema, type ReportIssueFormValues } from "./schemas";
import {
  issueAreaOptions,
  issueSeverityOptions,
  supportErrorMessage,
} from "./support-content";

const issueDefaults: ReportIssueFormValues = {
  area: "website",
  description: "",
  email: "",
  name: "",
  severity: "normal",
  stepsToReproduce: "",
  summary: "",
};

export function ReportIssueForm() {
  const l = useMessageCopy();
  const queryClient = useQueryClient();
  const [submittedTicket, setSubmittedTicket] =
    React.useState<SupportTicketDto | null>(null);
  const [submissionError, setSubmissionError] = React.useState<string | null>(
    null,
  );
  const form = useForm<ReportIssueFormValues>({
    defaultValues: issueDefaults,
    resolver: zodResolver(reportIssueSchema),
  });
  const mutation = useMutation({
    mutationFn: services.support.reportIssue.bind(services.support),
  });

  async function handleSubmit(values: ReportIssueFormValues) {
    setSubmissionError(null);
    setSubmittedTicket(null);

    const request: ReportIssueRequest = {
      ...values,
      stepsToReproduce: values.stepsToReproduce || null,
    };

    try {
      const ticket = await mutation.mutateAsync(request);
      setSubmittedTicket(ticket);
      form.reset(issueDefaults);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.support.tickets,
      });
      toast.success(`Issue ${ticket.reference} created.`);
    } catch (error) {
      const message = supportErrorMessage(error);
      setSubmissionError(message);
      toast.error("Issue report was not created.");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{l("Report an issue")}</CardTitle>
        <CardDescription>
          {l(
            "Record a reproducible website, account, Flight Plan, or AVLpilot problem.",
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            className="space-y-5"
            noValidate
            onSubmit={form.handleSubmit(handleSubmit)}
          >
            {submittedTicket ? (
              <Alert aria-live="polite" variant="success">
                <CheckCircle2 aria-hidden="true" />
                <AlertTitle>{l("Issue report received")}</AlertTitle>
                <AlertDescription>
                  Reference{" "}
                  <span className="mono-value text-foreground font-semibold">
                    {submittedTicket.reference}
                  </span>
                  {l(
                    ". The report is now stored in the AVL Network support system.",
                  )}
                </AlertDescription>
              </Alert>
            ) : null}
            {submissionError ? (
              <Alert variant="destructive">
                <AlertTitle>{l("Issue could not be saved")}</AlertTitle>
                <AlertDescription>{submissionError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{l("Name")}</FormLabel>
                    <FormControl>
                      <Input
                        autoComplete="name"
                        placeholder="Alex Morgan"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{l("Email")}</FormLabel>
                    <FormControl>
                      <Input
                        autoComplete="email"
                        inputMode="email"
                        placeholder="pilot@example.com"
                        type="email"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="area"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{l("Affected area")}</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={l("Choose an area")} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {issueAreaOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {l(option.label)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="severity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{l("Impact")}</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={l("Choose the impact")} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {issueSeverityOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {l(option.label)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="summary"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{l("Summary")}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={l("Briefly describe what went wrong")}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{l("Description")}</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder={l(
                        "Describe what you expected and what happened instead.",
                      )}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="stepsToReproduce"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {l("Steps to reproduce")}{" "}
                    <span className="text-muted-foreground font-normal">
                      {l("(optional)")}
                    </span>
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="1. Open…&#10;2. Select…&#10;3. Observe…"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    {l("List the smallest repeatable sequence you know.")}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button disabled={mutation.isPending} type="submit">
              {mutation.isPending ? (
                <LoadingSpinner
                  className="text-primary-foreground"
                  label="Saving issue"
                />
              ) : (
                <>
                  <Send aria-hidden="true" />
                  {l("Submit issue")}
                </>
              )}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
