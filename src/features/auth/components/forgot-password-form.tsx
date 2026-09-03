"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  Mail,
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
  type ForgotPasswordFormValues,
  forgotPasswordSchema,
} from "../schemas";
import { getAuthErrorMessage } from "../utils";
import { FieldMessage } from "./field-message";

export function ForgotPasswordForm() {
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const {
    formState: { errors },
    handleSubmit,
    register,
    reset,
  } = useForm<ForgotPasswordFormValues>({
    defaultValues: { email: "" },
    resolver: zodResolver(forgotPasswordSchema),
  });

  const resetMutation = useMutation({
    mutationFn: (values: ForgotPasswordFormValues) =>
      services.auth.requestPasswordReset(values),
  });

  async function requestReset(values: ForgotPasswordFormValues) {
    setConfirmation(null);
    try {
      const result = await resetMutation.mutateAsync(values);
      setConfirmation(result.message);
      toast.success("Recovery request accepted", {
        description: "If the account exists, a recovery link is ready.",
      });
    } catch {
      setConfirmation(null);
    }
  }

  const errorMessage = resetMutation.error
    ? getAuthErrorMessage(
        resetMutation.error,
        "We could not prepare account recovery. Try again.",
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
          <AlertTitle>Recovery step prepared</AlertTitle>
          <AlertDescription>{confirmation}</AlertDescription>
        </Alert>
        <p className="text-muted-foreground text-sm leading-6">
          In development, the secure recovery link is captured in the server
          console. This response does not reveal whether an account exists.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button asChild>
            <Link href="/sign-in">
              <ArrowLeft aria-hidden="true" />
              Return to sign in
            </Link>
          </Button>
          <Button
            onClick={() => {
              setConfirmation(null);
              reset();
              resetMutation.reset();
            }}
            variant="outline"
          >
            Try another email
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {errorMessage ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Recovery unavailable</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <form
        className="space-y-5"
        noValidate
        onSubmit={handleSubmit(requestReset)}
      >
        <div>
          <Label htmlFor="recovery-email">Email address</Label>
          <Input
            aria-describedby={
              errors.email ? "recovery-email-error" : "recovery-email-help"
            }
            aria-invalid={Boolean(errors.email)}
            autoComplete="email"
            className="mt-2"
            id="recovery-email"
            inputMode="email"
            placeholder="pilot@example.com"
            type="email"
            {...register("email")}
          />
          <p
            className="text-muted-foreground mt-1.5 text-xs leading-5"
            id="recovery-email-help"
          >
            Use the address associated with your AVL pilot account.
          </p>
          <FieldMessage
            id="recovery-email-error"
            message={errors.email?.message}
          />
        </div>

        <Button
          className="w-full"
          disabled={resetMutation.isPending}
          size="lg"
          type="submit"
        >
          {resetMutation.isPending ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : (
            <Mail aria-hidden="true" />
          )}
          {resetMutation.isPending
            ? "Preparing recovery…"
            : "Continue account recovery"}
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
