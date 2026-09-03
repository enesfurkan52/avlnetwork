"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Save } from "lucide-react";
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
import { Combobox } from "@/components/ui/combobox";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  useFormField,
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
import type { ProfileSettingsDto } from "@/contracts";
import { useMessageCopy } from "@/i18n/message-copy";
import { queryKeys } from "@/lib/query-keys";
import { countries, simulatorOptionsForCurrent } from "@/domain/catalogs";
import { services } from "@/services";

import {
  profileSettingsSchema,
  type ProfileSettingsFormValues,
} from "./schemas";
import { settingsErrorMessage } from "./settings-utils";

const countryOptions = countries.map((country) => ({
  keywords: [country.code],
  label: `${country.name} (${country.code})`,
  value: country.code,
}));

function CountryControl({
  onChange,
  value,
}: {
  onChange: (value: string) => void;
  value: string;
}) {
  const copy = useMessageCopy();
  const { error, formDescriptionId, formItemId, formMessageId } =
    useFormField();
  return (
    <Combobox
      aria-describedby={
        error ? `${formDescriptionId} ${formMessageId}` : formDescriptionId
      }
      aria-invalid={Boolean(error)}
      emptyMessage={copy("No country matches your search.")}
      id={formItemId}
      onValueChange={onChange}
      options={countryOptions}
      placeholder={copy("Select country")}
      searchPlaceholder={copy("Search countries")}
      value={value}
    />
  );
}

export function ProfileSettingsForm({
  profile,
}: {
  profile: ProfileSettingsDto;
}) {
  const copy = useMessageCopy();
  const queryClient = useQueryClient();
  const [saved, setSaved] = React.useState(false);
  const [submissionError, setSubmissionError] = React.useState<string | null>(
    null,
  );
  const form = useForm<ProfileSettingsFormValues>({
    defaultValues: {
      ...profile,
      bio: profile.bio ?? "",
    },
    resolver: zodResolver(profileSettingsSchema),
  });
  const mutation = useMutation({
    mutationFn: services.settings.updateProfile.bind(services.settings),
  });

  React.useEffect(() => {
    form.reset({ ...profile, bio: profile.bio ?? "" });
  }, [form, profile]);

  async function handleSubmit(values: ProfileSettingsFormValues) {
    setSaved(false);
    setSubmissionError(null);
    try {
      const updated = await mutation.mutateAsync({
        ...values,
        bio: values.bio || null,
      });
      queryClient.setQueryData(queryKeys.settings.current, updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.users.current }),
        queryClient.invalidateQueries({ queryKey: queryKeys.auth.session }),
      ]);
      setSaved(true);
      toast.success(copy("Profile settings saved."));
    } catch (error) {
      setSubmissionError(settingsErrorMessage(error));
      toast.error(copy("Profile settings were not saved."));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{copy("Profile settings")}</CardTitle>
        <CardDescription>
          {copy(
            "Update the public identity and simulator preference associated with your Pilot ID.",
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
            {saved ? (
              <Alert aria-live="polite" variant="success">
                <CheckCircle2 aria-hidden="true" />
                <AlertTitle>{copy("Profile settings saved")}</AlertTitle>
                <AlertDescription>
                  {copy(
                    "Your portal identity now uses these updated preferences.",
                  )}
                </AlertDescription>
              </Alert>
            ) : null}
            {submissionError ? (
              <Alert variant="destructive">
                <AlertTitle>
                  {copy("Profile settings could not be saved")}
                </AlertTitle>
                <AlertDescription>{submissionError}</AlertDescription>
              </Alert>
            ) : null}

            <FormField
              control={form.control}
              name="displayName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{copy("Public display name")}</FormLabel>
                  <FormControl>
                    <Input autoComplete="nickname" {...field} />
                  </FormControl>
                  <FormDescription>
                    {copy(
                      "Shown with your Pilot ID and callsign. Your real name remains private.",
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="countryCode"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{copy("Country")}</FormLabel>
                    <CountryControl
                      onChange={field.onChange}
                      value={field.value}
                    />
                    <FormDescription>
                      {copy("Used for profile context and regional defaults.")}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="preferredSimulator"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{copy("Preferred simulator")}</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={copy("Select simulator")} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {simulatorOptionsForCurrent(
                          profile.preferredSimulator,
                        ).map((simulator) => (
                          <SelectItem
                            key={simulator.value}
                            value={simulator.value}
                          >
                            {simulator.label}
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
              name="bio"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{copy("Pilot bio")}</FormLabel>
                  <FormControl>
                    <Textarea
                      className="min-h-28"
                      placeholder={copy(
                        "Share a concise note about your simulation interests.",
                      )}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    {field.value.length}/240 {copy("characters")}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button disabled={mutation.isPending} type="submit">
              {mutation.isPending ? (
                <LoadingSpinner
                  className="text-primary-foreground"
                  label={copy("Saving profile")}
                />
              ) : (
                <>
                  <Save aria-hidden="true" />
                  {copy("Save profile")}
                </>
              )}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
