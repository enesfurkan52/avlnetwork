"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Send } from "lucide-react";
import * as React from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import type { SupportTicketDto } from "@/contracts";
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

import { contactSupportSchema, type ContactSupportFormValues } from "./schemas";
import { supportCategoryOptions, supportErrorMessage } from "./support-content";

const contactDefaults: ContactSupportFormValues = {
  category: "technical",
  email: "",
  message: "",
  name: "",
  subject: "",
};

export function ContactSupportForm() {
  const l = useMessageCopy();
  const queryClient = useQueryClient();
  const [submittedTicket, setSubmittedTicket] =
    React.useState<SupportTicketDto | null>(null);
  const [submissionError, setSubmissionError] = React.useState<string | null>(
    null,
  );
  const form = useForm<ContactSupportFormValues>({
    defaultValues: contactDefaults,
    resolver: zodResolver(contactSupportSchema),
  });
  const mutation = useMutation({
    mutationFn: services.support.submitContact.bind(services.support),
  });

  async function handleSubmit(values: ContactSupportFormValues) {
    setSubmissionError(null);
    setSubmittedTicket(null);

    try {
      const ticket = await mutation.mutateAsync(values);
      setSubmittedTicket(ticket);
      form.reset(contactDefaults);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.support.tickets,
      });
      toast.success(`Support request ${ticket.reference} created.`);
    } catch (error) {
      const message = supportErrorMessage(error);
      setSubmissionError(message);
      toast.error("Support request was not created.");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{l("Contact support")}</CardTitle>
        <CardDescription>
          {l(
            "Ask about your account, flight operations, rules, or general technical guidance.",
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
                <AlertTitle>{l("Support request received")}</AlertTitle>
                <AlertDescription>
                  Reference{" "}
                  <span className="mono-value text-foreground font-semibold">
                    {submittedTicket.reference}
                  </span>
                  {l(". Your request is now recorded in AVL Network support.")}
                </AlertDescription>
              </Alert>
            ) : null}
            {submissionError ? (
              <Alert variant="destructive">
                <AlertTitle>{l("Request could not be saved")}</AlertTitle>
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

            <FormField
              control={form.control}
              name="category"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{l("Topic")}</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue
                          placeholder={l("Choose a support topic")}
                        />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {supportCategoryOptions.map((option) => (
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
              name="subject"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{l("Subject")}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={l("What can we help with?")}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="message"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{l("Message")}</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder={l(
                        "Describe the question and include any details that may help us understand it.",
                      )}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    {l(
                      "Do not include passwords, authentication codes, or other secrets.",
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button disabled={mutation.isPending} type="submit">
              {mutation.isPending ? (
                <LoadingSpinner
                  className="text-primary-foreground"
                  label="Saving request"
                />
              ) : (
                <>
                  <Send aria-hidden="true" />
                  {l("Submit request")}
                </>
              )}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
