"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCircle2, Save } from "lucide-react";
import * as React from "react";
import { Controller, useForm } from "react-hook-form";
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
import { LoadingSpinner } from "@/components/ui/loading-state";
import type { NotificationSettingsDto } from "@/contracts";
import { useMessageCopy } from "@/i18n/message-copy";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";

import {
  notificationSettingsSchema,
  type NotificationSettingsFormValues,
} from "./schemas";
import { SettingsToggle } from "./settings-toggle";
import { settingsErrorMessage } from "./settings-utils";

const notificationOptions = [
  {
    description: "Major platform, policy, and membership notices.",
    label: "Network announcements",
    name: "networkAnnouncements",
  },
  {
    description:
      "AVLpilot releases, compatibility notes, and update readiness.",
    label: "AVLpilot updates",
    name: "clientUpdates",
  },
  {
    description:
      "Operational focus areas, maintenance, and time-sensitive guidance.",
    label: "Operations notices",
    name: "operationsNotices",
  },
  {
    description:
      "A lower-frequency digest of community dispatches and highlights.",
    label: "Community digest",
    name: "communityDigest",
  },
] as const satisfies readonly {
  description: string;
  label: string;
  name: keyof NotificationSettingsFormValues;
}[];

export function NotificationSettingsForm({
  notifications,
}: {
  notifications: NotificationSettingsDto;
}) {
  const copy = useMessageCopy();
  const queryClient = useQueryClient();
  const [saved, setSaved] = React.useState(false);
  const [submissionError, setSubmissionError] = React.useState<string | null>(
    null,
  );
  const form = useForm<NotificationSettingsFormValues>({
    defaultValues: notifications,
    resolver: zodResolver(notificationSettingsSchema),
  });
  const mutation = useMutation({
    mutationFn: services.settings.updateNotifications.bind(services.settings),
  });

  React.useEffect(() => {
    form.reset(notifications);
  }, [form, notifications]);

  async function handleSubmit(values: NotificationSettingsFormValues) {
    setSaved(false);
    setSubmissionError(null);
    try {
      const updated = await mutation.mutateAsync(values);
      queryClient.setQueryData(queryKeys.settings.current, updated);
      setSaved(true);
      toast.success(copy("Notification preferences saved."));
    } catch (error) {
      setSubmissionError(settingsErrorMessage(error));
      toast.error(copy("Notification preferences were not saved."));
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="bg-primary/10 text-primary mb-2 flex size-10 items-center justify-center rounded-lg">
          <Bell aria-hidden="true" className="size-5" />
        </div>
        <CardTitle>{copy("Notification preferences")}</CardTitle>
        <CardDescription>
          {copy(
            "Choose which network topics should be prepared for delivery when a notification backend is connected.",
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-5"
          noValidate
          onSubmit={form.handleSubmit(handleSubmit)}
        >
          {saved ? (
            <Alert aria-live="polite" variant="success">
              <CheckCircle2 aria-hidden="true" />
              <AlertTitle>{copy("Notification preferences saved")}</AlertTitle>
              <AlertDescription>
                {copy("Your local settings now reflect these topic choices.")}
              </AlertDescription>
            </Alert>
          ) : null}
          {submissionError ? (
            <Alert variant="destructive">
              <AlertTitle>{copy("Preferences could not be saved")}</AlertTitle>
              <AlertDescription>{submissionError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-3">
            {notificationOptions.map((option) => (
              <Controller
                control={form.control}
                key={option.name}
                name={option.name}
                render={({ field }) => (
                  <SettingsToggle
                    checked={field.value}
                    description={copy(option.description)}
                    disabled={mutation.isPending}
                    id={`notifications-${option.name}`}
                    label={copy(option.label)}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            ))}
          </div>

          <Button disabled={mutation.isPending} type="submit">
            {mutation.isPending ? (
              <LoadingSpinner
                className="text-primary-foreground"
                label={copy("Saving notifications")}
              />
            ) : (
              <>
                <Save aria-hidden="true" />
                {copy("Save notifications")}
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
