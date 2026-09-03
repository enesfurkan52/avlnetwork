import { z } from "zod";

import { Simulator } from "@/contracts";

const passwordSchema = z
  .string()
  .min(12, "Use at least 12 characters.")
  .regex(/[a-z]/, "Add a lowercase letter.")
  .regex(/[A-Z]/, "Add an uppercase letter.")
  .regex(/[0-9]/, "Add a number.")
  .regex(/[^A-Za-z0-9]/, "Add a symbol.");

export const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
  rememberMe: z.boolean(),
});

export const registerSchema = z
  .object({
    realName: z
      .string()
      .trim()
      .min(3, "Enter your full real name.")
      .max(80, "Keep your real name under 80 characters.")
      .refine(
        (value) => value.split(/\s+/).filter(Boolean).length >= 2,
        "Enter your first and last name.",
      ),
    displayName: z
      .string()
      .trim()
      .min(2, "Use at least 2 characters.")
      .max(40, "Keep your display name under 40 characters."),
    email: z.string().trim().email("Enter a valid email address."),
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your password."),
    countryCode: z.string().length(2, "Select your country."),
    preferredSimulator: z.enum([
      Simulator.Msfs2024,
      Simulator.Msfs2020,
      Simulator.XPlane11,
      Simulator.XPlane12,
    ]),
    acceptRules: z.boolean().refine(Boolean, {
      message:
        "Accept the Terms of Use and Network Rules to create an account.",
    }),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});

export const pilotIdReminderSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password.").max(128),
});

export type SignInFormValues = z.infer<typeof signInSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;
export type PilotIdReminderFormValues = z.infer<typeof pilotIdReminderSchema>;

export interface PasswordStrength {
  score: number;
  label: "Very weak" | "Developing" | "Fair" | "Strong" | "Excellent";
  checks: {
    length: boolean;
    mixedCase: boolean;
    number: boolean;
    symbol: boolean;
  };
}

export function getPasswordStrength(password: string): PasswordStrength {
  const checks = {
    length: password.length >= 12,
    mixedCase: /[a-z]/.test(password) && /[A-Z]/.test(password),
    number: /[0-9]/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  };
  const score =
    Object.values(checks).filter(Boolean).length +
    (password.length >= 14 && Object.values(checks).every(Boolean) ? 1 : 0);
  const labels = [
    "Very weak",
    "Very weak",
    "Developing",
    "Fair",
    "Strong",
    "Excellent",
  ] as const;

  return {
    score,
    label: labels[score] ?? "Very weak",
    checks,
  };
}
