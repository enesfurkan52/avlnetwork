"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, LockKeyhole, Save, ShieldCheck } from "lucide-react";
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
import type { PrivacySettingsDto } from "@/contracts";
import { useMessageCopy } from "@/i18n/message-copy";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";

import {
  privacySettingsSchema,
  type PrivacySettingsFormValues,
} from "./schemas";
import { SettingsToggle } from "./settings-toggle";
import { settingsErrorMessage } from "./settings-utils";

const privacyOptions = [
  {
    description:
      "Allow other pilots to find your display identity and Pilot ID.",
    label: "Discoverable pilot profile",
    name: "profileDiscoverable",
  },
  {
    description:
      "Allow totals such as flights, hours, and distance on your public profile.",
    label: "Show flight statistics",
    name: "showFlightStatistics",
  },
  {
    description:
      "Allow completed flight records to appear with your public identity.",
    label: "Show flight history",
    name: "showFlightHistory",
  },
] as const satisfies readonly {
  description: string;
  label: string;
  name: keyof PrivacySettingsFormValues;
}[];

export function PrivacySettingsForm({
  privacy,
}: {
  privacy: PrivacySettingsDto;
}) {
  const copy = useMessageCopy();
  const queryClient = useQueryClient();
  const [saved, setSaved] = React.useState(false);
  const [submissionError, setSubmissionError] = React.useState<string | null>(
    null,
  );
  const form = useForm<PrivacySettingsFormValues>({
    defaultValues: privacy,
    resolver: zodResolver(privacySettingsSchema),
  });
  const mutation = useMutation({
    mutationFn: services.settings.updatePrivacy.bind(services.settings),
  });

  React.useEffect(() => {
    form.reset(privacy);
  }, [form, privacy]);

  async function handleSubmit(values: PrivacySettingsFormValues) {
    setSaved(false);
    setSubmissionError(null);
    try {
      const updated = await mutation.mutateAsync(values);
      queryClient.setQueryData(queryKeys.settings.current, updated);
      setSaved(true);
      toast.success(copy("Privacy preferences saved."));
    } catch (error) {
      setSubmissionError(settingsErrorMessage(error));
      toast.error(copy("Privacy preferences were not saved."));
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="bg-primary/10 text-primary mb-2 flex size-10 items-center justify-center rounded-lg">
          <ShieldCheck aria-hidden="true" className="size-5" />
        </div>
        <CardTitle>{copy("Privacy controls")}</CardTitle>
        <CardDescription>
          {copy(
            "Control the discoverability of your display identity and flight activity.",
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-5"
          noValidate
          onSubmit={form.handleSubmit(handleSubmit)}
        >
          <Alert variant="info">
            <LockKeyhole aria-hidden="true" />
            <AlertTitle>
              {copy("Real name and email remain private")}
            </AlertTitle>
            <AlertDescription>
              {copy(
                "These controls never expose your registered real name, email, password, or other account-only information. Public surfaces use your display name, Pilot ID, and callsign.",
              )}
            </AlertDescription>
          </Alert>
          {saved ? (
            <Alert aria-live="polite" variant="success">
              <CheckCircle2 aria-hidden="true" />
              <AlertTitle>{copy("Privacy preferences saved")}</AlertTitle>
              <AlertDescription>
                {copy(
                  "Your local profile visibility now reflects these choices.",
                )}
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
            {privacyOptions.map((option) => (
              <Controller
                control={form.control}
                key={option.name}
                name={option.name}
                render={({ field }) => (
                  <SettingsToggle
                    checked={field.value}
                    description={copy(option.description)}
                    disabled={mutation.isPending}
                    id={`privacy-${option.name}`}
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
                label={copy("Saving privacy")}
              />
            ) : (
              <>
                <Save aria-hidden="true" />
                {copy("Save privacy")}
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
