"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import {
  CircleAlert,
  Info,
  LoaderCircle,
  LockKeyhole,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Reveal } from "@/components/motion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { RegisterRequest } from "@/contracts";
import { Simulator } from "@/contracts";
import { supportedSimulators } from "@/domain/catalogs";
import { services } from "@/services";
import { useMessageCopy } from "@/i18n/message-copy";

import { type RegisterFormValues, registerSchema } from "../schemas";
import { withRegistrationDeviceProof } from "../registration-device";
import { getAuthErrorMessage, getAuthFieldError } from "../utils";
import { CountryCombobox } from "./country-combobox";
import { FieldMessage } from "./field-message";
import { PasswordInput } from "./password-input";
import { PasswordStrengthMeter } from "./password-strength";

export function RegistrationForm() {
  const l = useMessageCopy();
  const legal = useTranslations("Legal");
  const router = useRouter();
  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
    setError,
  } = useForm<RegisterFormValues>({
    defaultValues: {
      realName: "",
      displayName: "",
      email: "",
      password: "",
      confirmPassword: "",
      countryCode: "",
      preferredSimulator: Simulator.Msfs2024,
      acceptRules: false,
    },
    resolver: zodResolver(registerSchema),
  });
  const password = useWatch({ control, name: "password" });

  const registerMutation = useMutation({
    mutationFn: async (request: RegisterRequest) =>
      services.auth.register(await withRegistrationDeviceProof(request)),
  });

  async function createAccount(values: RegisterFormValues) {
    const request: RegisterRequest = {
      realName: values.realName,
      displayName: values.displayName,
      email: values.email,
      password: values.password,
      countryCode: values.countryCode,
      preferredSimulator: values.preferredSimulator,
      acceptRules: values.acceptRules,
    };

    try {
      const result = await registerMutation.mutateAsync(request);
      toast.success(l("Registration received"), {
        description:
          result.status === "active" && result.pilotId
            ? `Your Pilot ID is ${result.pilotId}. Your account is ready to sign in.`
            : result.message,
      });
      router.replace(
        result.verificationRequired ? "/verification-sent" : "/sign-in",
      );
      router.refresh();
    } catch (error) {
      const emailError = getAuthFieldError(error, "email");
      if (emailError) {
        setError("email", { message: emailError, type: "server" });
      }
    }
  }

  const errorMessage = registerMutation.error
    ? getAuthErrorMessage(
        registerMutation.error,
        l("We could not create your account. Review the form and try again."),
      )
    : null;

  return (
    <div className="space-y-6">
      <Alert variant="info">
        <LockKeyhole aria-hidden="true" />
        <AlertTitle>{l("Your real name stays private")}</AlertTitle>
        <AlertDescription>
          {l(
            "Network-facing examples use your display name, Pilot ID, and callsign. Your registered real name remains account-only information.",
          )}
        </AlertDescription>
      </Alert>

      {errorMessage ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>{l("Account could not be created")}</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <form
        className="space-y-8"
        noValidate
        onSubmit={handleSubmit(createAccount)}
      >
        <Reveal>
          <fieldset>
            <legend className="text-sm font-semibold">
              {l("Pilot identity")}
            </legend>
            <p className="text-muted-foreground mt-1 text-xs leading-5">
              {l(
                "Private account identity and the name other pilots will see.",
              )}
            </p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <Label htmlFor="register-real-name">{l("Real name")}</Label>
                <Input
                  aria-describedby={
                    errors.realName
                      ? "register-real-name-help register-real-name-error"
                      : "register-real-name-help"
                  }
                  aria-invalid={Boolean(errors.realName)}
                  autoComplete="name"
                  className="mt-2"
                  id="register-real-name"
                  placeholder="Alex Morgan"
                  {...register("realName")}
                />
                <p
                  className="text-muted-foreground mt-1.5 flex items-center gap-1.5 text-xs"
                  id="register-real-name-help"
                >
                  <LockKeyhole aria-hidden="true" className="size-3.5" />
                  {l("Never shown on your public profile.")}
                </p>
                <FieldMessage
                  id="register-real-name-error"
                  message={errors.realName?.message}
                />
              </div>

              <div>
                <Label htmlFor="register-display-name">
                  {l("Public display name")}
                </Label>
                <Input
                  aria-describedby={
                    errors.displayName
                      ? "register-display-name-error"
                      : undefined
                  }
                  aria-invalid={Boolean(errors.displayName)}
                  autoComplete="nickname"
                  className="mt-2"
                  id="register-display-name"
                  placeholder="Alex M."
                  {...register("displayName")}
                />
                <p className="text-muted-foreground mt-1.5 text-xs">
                  {l("Shown beside your Pilot ID and callsign.")}
                </p>
                <FieldMessage
                  id="register-display-name-error"
                  message={errors.displayName?.message}
                />
              </div>
            </div>
          </fieldset>
        </Reveal>

        <div className="bg-border h-px" />

        <Reveal>
          <fieldset>
            <legend className="text-sm font-semibold">
              {l("Account details")}
            </legend>
            <p className="text-muted-foreground mt-1 text-xs leading-5">
              {l("Used to secure and personalize your pilot account.")}
            </p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="register-email">{l("Email address")}</Label>
                <Input
                  aria-describedby={
                    errors.email ? "register-email-error" : undefined
                  }
                  aria-invalid={Boolean(errors.email)}
                  autoComplete="email"
                  className="mt-2"
                  id="register-email"
                  inputMode="email"
                  placeholder="pilot@example.com"
                  type="email"
                  {...register("email")}
                />
                <FieldMessage
                  id="register-email-error"
                  message={errors.email?.message}
                />
              </div>

              <div>
                <Label htmlFor="register-password">{l("Password")}</Label>
                <PasswordInput
                  aria-describedby={
                    errors.password ? "register-password-error" : undefined
                  }
                  aria-invalid={Boolean(errors.password)}
                  autoComplete="new-password"
                  className="mt-2"
                  id="register-password"
                  placeholder={l("Create a strong password")}
                  {...register("password")}
                />
                <PasswordStrengthMeter password={password} />
                <FieldMessage
                  id="register-password-error"
                  message={errors.password?.message}
                />
              </div>

              <div>
                <Label htmlFor="register-confirm-password">
                  {l("Confirm password")}
                </Label>
                <PasswordInput
                  aria-describedby={
                    errors.confirmPassword
                      ? "register-confirm-password-error"
                      : undefined
                  }
                  aria-invalid={Boolean(errors.confirmPassword)}
                  autoComplete="new-password"
                  className="mt-2"
                  id="register-confirm-password"
                  placeholder={l("Repeat your password")}
                  {...register("confirmPassword")}
                />
                <FieldMessage
                  id="register-confirm-password-error"
                  message={errors.confirmPassword?.message}
                />
              </div>
            </div>
          </fieldset>
        </Reveal>

        <div className="bg-border h-px" />

        <Reveal>
          <fieldset>
            <legend className="text-sm font-semibold">
              {l("Flying preferences")}
            </legend>
            <p className="text-muted-foreground mt-1 text-xs leading-5">
              {l("These defaults can be updated later from account settings.")}
            </p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <Controller
                control={control}
                name="countryCode"
                render={({ field, fieldState }) => (
                  <div>
                    <Label htmlFor="register-country">{l("Country")}</Label>
                    <div className="mt-2">
                      <CountryCombobox
                        describedBy={
                          fieldState.error
                            ? "register-country-error"
                            : undefined
                        }
                        id="register-country"
                        invalid={Boolean(fieldState.error)}
                        onBlur={field.onBlur}
                        onChange={field.onChange}
                        value={field.value}
                      />
                    </div>
                    <FieldMessage
                      id="register-country-error"
                      message={fieldState.error?.message}
                    />
                  </div>
                )}
              />

              <Controller
                control={control}
                name="preferredSimulator"
                render={({ field, fieldState }) => (
                  <div>
                    <Label htmlFor="register-simulator">
                      {l("Preferred simulator")}
                    </Label>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <SelectTrigger
                        aria-describedby={
                          fieldState.error
                            ? "register-simulator-error"
                            : undefined
                        }
                        aria-invalid={Boolean(fieldState.error)}
                        className="mt-2"
                        id="register-simulator"
                        onBlur={field.onBlur}
                      >
                        <SelectValue placeholder={l("Select simulator")} />
                      </SelectTrigger>
                      <SelectContent>
                        {supportedSimulators.map((simulator) => (
                          <SelectItem
                            key={simulator.value}
                            value={simulator.value}
                          >
                            {simulator.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldMessage
                      id="register-simulator-error"
                      message={fieldState.error?.message}
                    />
                  </div>
                )}
              />
            </div>
          </fieldset>
        </Reveal>

        <Controller
          control={control}
          name="acceptRules"
          render={({ field, fieldState }) => (
            <div
              className={
                "rounded-xl border p-4 " +
                (fieldState.error
                  ? "border-destructive/45 bg-destructive/5"
                  : "border-border bg-card/55")
              }
            >
              <div className="flex items-start gap-3">
                <Checkbox
                  aria-describedby={
                    fieldState.error
                      ? "register-rules-error"
                      : "register-rules-help"
                  }
                  aria-invalid={Boolean(fieldState.error)}
                  checked={field.value}
                  id="register-rules"
                  onBlur={field.onBlur}
                  onCheckedChange={(checked) =>
                    field.onChange(checked === true)
                  }
                />
                <div>
                  <Label
                    className="cursor-pointer leading-5"
                    htmlFor="register-rules"
                  >
                    {legal("registrationAcceptance")}
                  </Label>
                  <p
                    className="text-muted-foreground mt-1 text-xs leading-5"
                    id="register-rules-help"
                  >
                    {legal("registrationHelp")}{" "}
                    <Link
                      className="text-primary focus-visible:ring-ring font-semibold underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:outline-none"
                      href="/terms"
                      rel="noreferrer"
                      target="_blank"
                    >
                      {legal("termsOfUse")}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </Link>
                    {", "}
                    <Link
                      className="text-primary focus-visible:ring-ring font-semibold underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:outline-none"
                      href="/rules"
                      rel="noreferrer"
                      target="_blank"
                    >
                      {legal("networkRules")}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </Link>
                    {", "}
                    <Link
                      className="text-primary focus-visible:ring-ring font-semibold underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:outline-none"
                      href="/privacy"
                      rel="noreferrer"
                      target="_blank"
                    >
                      {legal("privacyPolicy")}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </Link>
                    {"."}
                  </p>
                  <FieldMessage
                    id="register-rules-error"
                    message={fieldState.error?.message}
                  />
                </div>
              </div>
            </div>
          )}
        />

        <Alert variant="default">
          <Info aria-hidden="true" />
          <AlertTitle>{l("Secure account creation")}</AlertTitle>
          <AlertDescription>
            {l(
              "Your password is securely hashed on the server. Verify the email Email delivery is currently disabled, so new accounts are activated immediately and can sign in after registration.",
            )}
          </AlertDescription>
        </Alert>

        <Button
          className="w-full"
          disabled={registerMutation.isPending}
          size="lg"
          type="submit"
        >
          {registerMutation.isPending ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : (
            <UserPlus aria-hidden="true" />
          )}
          {registerMutation.isPending
            ? l("Creating pilot account…")
            : l("Create pilot account")}
        </Button>
      </form>

      <p className="text-muted-foreground text-center text-sm">
        {l("Already have an account?")}{" "}
        <Link
          className="text-primary focus-visible:ring-ring font-semibold underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:outline-none"
          href="/sign-in"
        >
          {l("Sign in")}
        </Link>
      </p>
    </div>
  );
}
