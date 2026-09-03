"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, KeyRound, LockKeyhole } from "lucide-react";
import * as React from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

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
import type { ChangePasswordRequest } from "@/contracts";
import { useMessageCopy } from "@/i18n/message-copy";
import { services } from "@/services";

import { changePasswordSchema, type ChangePasswordFormValues } from "./schemas";
import { settingsErrorMessage } from "./settings-utils";

const passwordDefaults: ChangePasswordFormValues = {
  confirmPassword: "",
  currentPassword: "",
  newPassword: "",
};

export function SecuritySettingsForm() {
  const copy = useMessageCopy();
  const [changed, setChanged] = React.useState(false);
  const [submissionError, setSubmissionError] = React.useState<string | null>(
    null,
  );
  const form = useForm<ChangePasswordFormValues>({
    defaultValues: passwordDefaults,
    resolver: zodResolver(changePasswordSchema),
  });
  const mutation = useMutation({
    mutationFn: services.settings.changePassword.bind(services.settings),
  });

  async function handleSubmit(values: ChangePasswordFormValues) {
    setChanged(false);
    setSubmissionError(null);
    const request: ChangePasswordRequest = {
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
    };

    try {
      await mutation.mutateAsync(request);
      form.reset(passwordDefaults);
      setChanged(true);
      toast.success(copy("Password changed securely."));
    } catch (error) {
      const message = settingsErrorMessage(error);
      setSubmissionError(message);
      if (message.toLocaleLowerCase("en-US").includes("current password")) {
        form.setError("currentPassword", { message, type: "server" });
      }
      toast.error(copy("Password was not changed."));
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="bg-primary/10 text-primary mb-2 flex size-10 items-center justify-center rounded-lg">
          <LockKeyhole aria-hidden="true" className="size-5" />
        </div>
        <CardTitle>{copy("Change password")}</CardTitle>
        <CardDescription>
          {copy(
            "Update the server-managed credential associated with this account.",
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            className="max-w-xl space-y-5"
            noValidate
            onSubmit={form.handleSubmit(handleSubmit)}
          >
            {changed ? (
              <Alert aria-live="polite" variant="success">
                <CheckCircle2 aria-hidden="true" />
                <AlertTitle>{copy("Password changed")}</AlertTitle>
                <AlertDescription>
                  {copy(
                    "Use the new password the next time this account signs in.",
                  )}
                </AlertDescription>
              </Alert>
            ) : null}
            {submissionError ? (
              <Alert variant="destructive">
                <AlertTitle>{copy("Password could not be changed")}</AlertTitle>
                <AlertDescription>{submissionError}</AlertDescription>
              </Alert>
            ) : null}

            <FormField
              control={form.control}
              name="currentPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{copy("Current password")}</FormLabel>
                  <FormControl>
                    <Input
                      autoComplete="current-password"
                      placeholder={copy("Enter current password")}
                      type="password"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="newPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{copy("New password")}</FormLabel>
                  <FormControl>
                    <Input
                      autoComplete="new-password"
                      placeholder={copy("Create a strong password")}
                      type="password"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    {copy(
                      "Use 12+ characters with uppercase, lowercase, a number, and a symbol.",
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{copy("Confirm new password")}</FormLabel>
                  <FormControl>
                    <Input
                      autoComplete="new-password"
                      placeholder={copy("Repeat the new password")}
                      type="password"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button disabled={mutation.isPending} type="submit">
              {mutation.isPending ? (
                <LoadingSpinner
                  className="text-primary-foreground"
                  label={copy("Changing password")}
                />
              ) : (
                <>
                  <KeyRound aria-hidden="true" />
                  {copy("Change password")}
                </>
              )}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
