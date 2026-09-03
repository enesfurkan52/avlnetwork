"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, KeyRound, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { queryKeys } from "@/lib/query-keys";
import { publicEnvironment } from "@/lib/env";
import { services } from "@/services";

import { type SignInFormValues, signInSchema } from "../schemas";
import { getAuthErrorMessage } from "../utils";
import { FieldMessage } from "./field-message";
import { PasswordInput } from "./password-input";

interface SignInFormProps {
  returnTo: string;
}

export function SignInForm({ returnTo }: SignInFormProps) {
  const t = useTranslations("Auth");
  const legal = useTranslations("Legal");
  const router = useRouter();
  const queryClient = useQueryClient();
  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
    reset,
  } = useForm<SignInFormValues>({
    defaultValues: {
      email: "",
      password: "",
      rememberMe: false,
    },
    resolver: zodResolver(signInSchema),
  });

  const signInMutation = useMutation({
    mutationFn: (values: SignInFormValues) => services.auth.signIn(values),
  });

  async function authenticate(values: SignInFormValues) {
    try {
      const result = await signInMutation.mutateAsync(values);
      queryClient.setQueryData(queryKeys.auth.session, result.session);
      queryClient.setQueryData(queryKeys.users.current, result.user);
      toast.success(t("welcome"), {
        description: t("workspaceReady"),
      });
      router.replace(returnTo);
      router.refresh();
    } catch {
      reset(values, { keepErrors: true });
    }
  }

  const errorMessage = signInMutation.error
    ? getAuthErrorMessage(signInMutation.error, t("fallbackError"))
    : null;

  return (
    <div className="space-y-5">
      {errorMessage ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>{t("unable")}</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <form
        className="space-y-5"
        noValidate
        onSubmit={handleSubmit(authenticate)}
      >
        <div>
          <Label htmlFor="sign-in-email">{t("email")}</Label>
          <Input
            aria-describedby={errors.email ? "sign-in-email-error" : undefined}
            aria-invalid={Boolean(errors.email)}
            autoComplete="email"
            className="mt-2"
            id="sign-in-email"
            inputMode="email"
            placeholder="pilot@example.com"
            type="email"
            {...register("email")}
          />
          <FieldMessage
            id="sign-in-email-error"
            message={errors.email?.message}
          />
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Label htmlFor="sign-in-password">{t("password")}</Label>
            {publicEnvironment.emailFlowsEnabled ? (
              <nav
                aria-label={t("recovery")}
                className="flex items-center gap-2 text-xs"
              >
                <Link
                  className="text-primary focus-visible:ring-ring rounded-sm font-semibold underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
                  href="/forgot-password"
                >
                  {t("forgotPassword")}
                </Link>
                <span aria-hidden="true" className="text-muted-foreground">
                  ·
                </span>
                <Link
                  className="text-primary focus-visible:ring-ring rounded-sm font-semibold underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
                  href="/forgot-pilot-id"
                >
                  {t("pilotIdHelp")}
                </Link>
              </nav>
            ) : null}
          </div>
          <PasswordInput
            aria-describedby={
              errors.password ? "sign-in-password-error" : undefined
            }
            aria-invalid={Boolean(errors.password)}
            autoComplete="current-password"
            className="mt-2"
            id="sign-in-password"
            placeholder={t("passwordPlaceholder")}
            {...register("password")}
          />
          <FieldMessage
            id="sign-in-password-error"
            message={errors.password?.message}
          />
        </div>

        <Controller
          control={control}
          name="rememberMe"
          render={({ field }) => (
            <div className="flex items-start gap-3">
              <Checkbox
                checked={field.value}
                id="remember-me"
                onBlur={field.onBlur}
                onCheckedChange={(checked) => field.onChange(checked === true)}
              />
              <div>
                <Label className="cursor-pointer" htmlFor="remember-me">
                  {t("remember")}
                </Label>
                <p className="text-muted-foreground mt-1 text-xs leading-5">
                  {t("rememberHelp")}
                </p>
              </div>
            </div>
          )}
        />

        <Button
          className="w-full"
          disabled={signInMutation.isPending}
          size="lg"
          type="submit"
        >
          {signInMutation.isPending ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : (
            <KeyRound aria-hidden="true" />
          )}
          {signInMutation.isPending ? t("signingIn") : t("signIn")}
        </Button>
      </form>

      <p className="text-muted-foreground text-center text-xs leading-5">
        {legal("signInNotice")}{" "}
        <Link
          className="text-primary focus-visible:ring-ring font-semibold underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:outline-none"
          href="/terms"
        >
          {legal("termsOfUse")}
        </Link>
        {" · "}
        <Link
          className="text-primary focus-visible:ring-ring font-semibold underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:outline-none"
          href="/privacy"
        >
          {legal("privacyPolicy")}
        </Link>
      </p>

      <p className="text-muted-foreground text-center text-sm">
        {t("new")}{" "}
        <Link
          className="text-primary focus-visible:ring-ring font-semibold underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:outline-none"
          href="/register"
        >
          {t("create")}
        </Link>
      </p>
    </div>
  );
}
