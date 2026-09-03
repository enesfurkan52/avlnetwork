import "server-only";

import { z } from "zod";

import type { UserSettingsDto } from "@/contracts";

import type { AuthenticatedRequest } from "./auth";
import { toUserProfileDto } from "./auth";
import { getDatabase } from "./db";
import { writeAudit } from "./audit";

export const notificationPreferenceSchema = z.object({
  networkAnnouncements: z.boolean(),
  clientUpdates: z.boolean(),
  operationsNotices: z.boolean(),
  communityDigest: z.boolean(),
});

export const privacyPreferenceSchema = z.object({
  profileDiscoverable: z.boolean(),
  showFlightStatistics: z.boolean(),
  showFlightHistory: z.boolean(),
});

async function preferenceFor(userId: string) {
  return getDatabase().userPreference.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}

export async function getUserSettings(
  auth: AuthenticatedRequest,
): Promise<UserSettingsDto> {
  const preference = await preferenceFor(auth.user.id);
  const profile = toUserProfileDto(auth.user);
  return {
    userId: auth.user.id,
    profile: {
      displayName: profile.displayName,
      countryCode: profile.countryCode,
      preferredSimulator: profile.preferredSimulator,
      bio: profile.bio,
    },
    notifications: {
      networkAnnouncements: preference.networkAnnouncements,
      clientUpdates: preference.clientUpdates,
      operationsNotices: preference.operationsNotices,
      communityDigest: preference.communityDigest,
    },
    privacy: {
      profileDiscoverable: preference.profileDiscoverable,
      showFlightStatistics: preference.showFlightStatistics,
      showFlightHistory: preference.showFlightHistory,
    },
    updatedAtUtc: preference.updatedAt.toISOString(),
  };
}

export async function updateNotificationPreferences(
  auth: AuthenticatedRequest,
  input: z.infer<typeof notificationPreferenceSchema>,
) {
  await getDatabase().userPreference.upsert({
    where: { userId: auth.user.id },
    create: { userId: auth.user.id, ...input },
    update: input,
  });
  await writeAudit({
    event: "NOTIFICATION_PREFERENCES_UPDATED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
  });
  return getUserSettings(auth);
}

export async function updatePrivacyPreferences(
  auth: AuthenticatedRequest,
  input: z.infer<typeof privacyPreferenceSchema>,
) {
  await getDatabase().userPreference.upsert({
    where: { userId: auth.user.id },
    create: { userId: auth.user.id, ...input },
    update: input,
  });
  await writeAudit({
    event: "PRIVACY_PREFERENCES_UPDATED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
  });
  return getUserSettings(auth);
}
