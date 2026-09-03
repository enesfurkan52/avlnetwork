import type {
  AnnouncementDto,
  AuthSessionDto,
  UserProfileDto,
} from "@/contracts";
import type { PortalIdentity, PortalNotification } from "@/components/layout";
import { formatUtcDate } from "@/lib/formatters";

const accountStatusLabels: Readonly<Record<string, string>> = {
  active: "Active pilot",
  pending: "Pending review",
  suspended: "Account suspended",
};

export function toPortalIdentity(user: UserProfileDto): PortalIdentity {
  return {
    avatarUrl: user.avatarUrl,
    displayName: user.displayName,
    email: user.email,
    pilotId: user.pilotId,
    statusLabel: accountStatusLabels[user.accountStatus] ?? "Pilot account",
  };
}

export function announcementsToNotifications(
  announcements: readonly AnnouncementDto[],
): readonly PortalNotification[] {
  return announcements.map((announcement) => ({
    description: announcement.excerpt,
    href: `/announcements/${announcement.slug}`,
    id: announcement.id,
    timestampLabel: formatUtcDate(announcement.publishedAtUtc),
    title: announcement.title,
    unread: true,
  }));
}

export interface PortalSessionValue {
  readonly session: AuthSessionDto;
  readonly user: UserProfileDto;
}
