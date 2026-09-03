"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import {
  ArrowLeft,
  BadgeHelp,
  CircleAlert,
  CircleCheck,
  LoaderCircle,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { services } from "@/services";

import {
  type PilotIdReminderFormValues,
  pilotIdReminderSchema,
} from "../schemas";
import { getAuthErrorMessage } from "../utils";
import { FieldMessage } from "./field-message";
import { PasswordInput } from "./password-input";

export function PilotIdReminderForm() {
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<PilotIdReminderFormValues>({
    defaultValues: { email: "", password: "" },
    resolver: zodResolver(pilotIdReminderSchema),
  });
  const reminderMutation = useMutation({
    mutationFn: (values: PilotIdReminderFormValues) =>
      services.auth.requestPilotIdReminder(values),
  });

  async function requestReminder(values: PilotIdReminderFormValues) {
    setConfirmation(null);
    try {
      const result = await reminderMutation.mutateAsync(values);
      setConfirmation(result.message);
      toast.success("Pilot ID request accepted", {
        description: "Check the inbox associated with your pilot account.",
      });
    } catch {
      setConfirmation(null);
    }
  }

  const errorMessage = reminderMutation.error
    ? getAuthErrorMessage(
        reminderMutation.error,
        "We could not prepare the Pilot ID reminder. Try again later.",
      )
    : null;

  if (confirmation) {
    return (
      <div className="space-y-6">
        <div className="bg-success/10 text-success flex size-12 items-center justify-center rounded-xl">
          <CircleCheck aria-hidden="true" className="size-6" />
        </div>
        <Alert variant="success">
          <CircleCheck aria-hidden="true" />
          <AlertTitle>Pilot ID request accepted</AlertTitle>
          <AlertDescription>{confirmation}</AlertDescription>
        </Alert>
        <p className="text-muted-foreground text-sm leading-6">
          This response does not confirm whether an account or credential is
          valid. Delivery is limited to active, verified pilot accounts.
        </p>
        <Button asChild className="w-full">
          <Link href="/sign-in">
            <ArrowLeft aria-hidden="true" />
            Return to sign in
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {errorMessage ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Reminder unavailable</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <form
        className="space-y-5"
        noValidate
        onSubmit={handleSubmit(requestReminder)}
      >
        <div>
          <Label htmlFor="pilot-id-email">Email address</Label>
          <Input
            aria-describedby={
              errors.email ? "pilot-id-email-error" : "pilot-id-email-help"
            }
            aria-invalid={Boolean(errors.email)}
            autoComplete="email"
            className="mt-2"
            id="pilot-id-email"
            inputMode="email"
            placeholder="pilot@example.com"
            type="email"
            {...register("email")}
          />
          <p
            className="text-muted-foreground mt-1.5 text-xs leading-5"
            id="pilot-id-email-help"
          >
            Use the address associated with your AVL pilot account.
          </p>
          <FieldMessage
            id="pilot-id-email-error"
            message={errors.email?.message}
          />
        </div>

        <div>
          <Label htmlFor="pilot-id-password">Password</Label>
          <PasswordInput
            aria-describedby={
              errors.password ? "pilot-id-password-error" : undefined
            }
            aria-invalid={Boolean(errors.password)}
            autoComplete="current-password"
            className="mt-2"
            id="pilot-id-password"
            placeholder="Enter your account password"
            {...register("password")}
          />
          <FieldMessage
            id="pilot-id-password-error"
            message={errors.password?.message}
          />
        </div>

        <Button
          className="w-full"
          disabled={reminderMutation.isPending}
          size="lg"
          type="submit"
        >
          {reminderMutation.isPending ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : (
            <BadgeHelp aria-hidden="true" />
          )}
          {reminderMutation.isPending
            ? "Preparing reminder…"
            : "Email my Pilot ID"}
        </Button>
      </form>

      <Button asChild className="w-full" variant="ghost">
        <Link href="/sign-in">
          <ArrowLeft aria-hidden="true" />
          Back to sign in
        </Link>
      </Button>
    </div>
  );
}
