import { z } from "zod";

import { Simulator } from "@/contracts";

export const profileSettingsSchema = z.object({
  bio: z.string().trim().max(240, "Keep your bio under 240 characters."),
  countryCode: z.string().length(2, "Select your country."),
  displayName: z
    .string()
    .trim()
    .min(2, "Use at least 2 characters.")
    .max(40, "Keep your display name under 40 characters."),
  preferredSimulator: z.enum([
    Simulator.Msfs2024,
    Simulator.Msfs2020,
    Simulator.XPlane11,
    Simulator.XPlane12,
    Simulator.Prepar3Dv6,
  ]),
});

export const notificationSettingsSchema = z.object({
  clientUpdates: z.boolean(),
  communityDigest: z.boolean(),
  networkAnnouncements: z.boolean(),
  operationsNotices: z.boolean(),
});

export const privacySettingsSchema = z.object({
  profileDiscoverable: z.boolean(),
  showFlightHistory: z.boolean(),
  showFlightStatistics: z.boolean(),
});

const strongPasswordSchema = z
  .string()
  .min(12, "Use at least 12 characters.")
  .regex(/[a-z]/, "Add a lowercase letter.")
  .regex(/[A-Z]/, "Add an uppercase letter.")
  .regex(/[0-9]/, "Add a number.")
  .regex(/[^A-Za-z0-9]/, "Add a symbol.");

export const changePasswordSchema = z
  .object({
    confirmPassword: z.string().min(1, "Confirm your new password."),
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: strongPasswordSchema,
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    message: "Choose a password different from your current password.",
    path: ["newPassword"],
  });

export type ProfileSettingsFormValues = z.infer<typeof profileSettingsSchema>;
export type NotificationSettingsFormValues = z.infer<
  typeof notificationSettingsSchema
>;
export type PrivacySettingsFormValues = z.infer<typeof privacySettingsSchema>;
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
