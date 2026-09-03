"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, KeyRound, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { services } from "@/services";

import { getAuthErrorMessage } from "../utils";
import { FieldMessage } from "./field-message";
import { PasswordInput } from "./password-input";

const schema = z
  .object({
    password: z
      .string()
      .min(12, "Use at least 12 characters.")
      .max(128)
      .regex(/[a-z]/)
      .regex(/[A-Z]/)
      .regex(/[0-9]/)
      .regex(/[^A-Za-z0-9]/),
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

type Values = z.infer<typeof schema>;

export function ResetPasswordForm() {
  const token = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.hash.slice(1)).get("token"),
    () => null,
  );
  const form = useForm<Values>({
    defaultValues: { password: "", confirmPassword: "" },
    resolver: zodResolver(schema),
  });
  const reset = useMutation({
    mutationFn: (values: Values) =>
      services.auth.confirmPasswordReset({
        token: token ?? "",
        password: values.password,
      }),
  });

  async function submit(values: Values) {
    if (!token) return;
    await reset.mutateAsync(values);
    window.history.replaceState(null, "", window.location.pathname);
  }

  if (reset.isSuccess) {
    return (
      <div className="space-y-6">
        <Alert variant="success">
          <CircleCheck aria-hidden="true" />
          <AlertTitle>Password reset</AlertTitle>
          <AlertDescription>
            All existing sessions were revoked. Sign in with your new password.
          </AlertDescription>
        </Alert>
        <Button asChild className="w-full">
          <Link href="/sign-in">Continue to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <form className="space-y-5" noValidate onSubmit={form.handleSubmit(submit)}>
      {!token ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Reset token missing</AlertTitle>
          <AlertDescription>
            Open the complete link from your recovery email.
          </AlertDescription>
        </Alert>
      ) : null}
      {reset.error ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Password was not reset</AlertTitle>
          <AlertDescription>
            {getAuthErrorMessage(reset.error)}
          </AlertDescription>
        </Alert>
      ) : null}
      <div>
        <Label htmlFor="reset-password">New password</Label>
        <PasswordInput
          className="mt-2"
          id="reset-password"
          autoComplete="new-password"
          {...form.register("password")}
        />
        <FieldMessage
          id="reset-password-error"
          message={form.formState.errors.password?.message}
        />
      </div>
      <div>
        <Label htmlFor="reset-confirm">Confirm new password</Label>
        <PasswordInput
          className="mt-2"
          id="reset-confirm"
          autoComplete="new-password"
          {...form.register("confirmPassword")}
        />
        <FieldMessage
          id="reset-confirm-error"
          message={form.formState.errors.confirmPassword?.message}
        />
      </div>
      <Button
        className="w-full"
        disabled={!token || reset.isPending}
        size="lg"
        type="submit"
      >
        {reset.isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <KeyRound aria-hidden="true" />
        )}
        {reset.isPending ? "Resetting…" : "Reset password"}
      </Button>
    </form>
  );
}
