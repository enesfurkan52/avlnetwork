"use client";

import { useQuery } from "@tanstack/react-query";
import { Bell, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Reveal } from "@/components/motion";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatUtcDateTime } from "@/lib/formatters";
import { useMessageCopy } from "@/i18n/message-copy";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";

import { NotificationSettingsForm } from "./notification-settings-form";
import { PrivacySettingsForm } from "./privacy-settings-form";
import { ProfileSettingsForm } from "./profile-settings-form";
import { SecuritySettingsForm } from "./security-settings-form";

function SettingsLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading account settings"
      className="space-y-8"
      role="status"
    >
      <div className="space-y-3">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-5 w-full max-w-2xl" />
      </div>
      <Skeleton className="h-12 w-full max-w-2xl rounded-lg" />
      <Skeleton className="h-[34rem] rounded-xl" />
    </div>
  );
}

export function SettingsPage() {
  const copy = useMessageCopy();
  const settingsQuery = useQuery({
    queryFn: services.settings.get.bind(services.settings),
    queryKey: queryKeys.settings.current,
  });

  if (settingsQuery.isPending) {
    return <SettingsLoading />;
  }

  if (settingsQuery.isError) {
    return (
      <ErrorState
        description={copy(
          "Your locally stored preferences could not be loaded. Try again to reopen account settings.",
        )}
        onRetry={() => void settingsQuery.refetch()}
        title={copy("Settings are unavailable")}
      />
    );
  }

  const settings = settingsQuery.data;

  return (
    <div className="space-y-8">
      <PageHeader
        actions={
          <Badge variant="outline">
            {copy("Updated")} {formatUtcDateTime(settings.updatedAtUtc)}
          </Badge>
        }
        description={copy(
          "Manage your network identity, credentials, communications, and public visibility. Identity and credentials are secured by the AVL Network API.",
        )}
        eyebrow={copy("Account")}
        title={copy("Account settings")}
      />

      <Reveal>
        <Tabs defaultValue="profile">
          <TabsList
            aria-label={copy("Account settings sections")}
            className="w-full justify-start"
          >
            <TabsTrigger value="profile">
              <UserRound aria-hidden="true" />
              {copy("Profile")}
            </TabsTrigger>
            <TabsTrigger value="security">
              <LockKeyhole aria-hidden="true" />
              {copy("Security")}
            </TabsTrigger>
            <TabsTrigger value="notifications">
              <Bell aria-hidden="true" />
              {copy("Notifications")}
            </TabsTrigger>
            <TabsTrigger value="privacy">
              <ShieldCheck aria-hidden="true" />
              {copy("Privacy")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="profile">
            <ProfileSettingsForm profile={settings.profile} />
          </TabsContent>
          <TabsContent value="security">
            <SecuritySettingsForm />
          </TabsContent>
          <TabsContent value="notifications">
            <NotificationSettingsForm notifications={settings.notifications} />
          </TabsContent>
          <TabsContent value="privacy">
            <PrivacySettingsForm privacy={settings.privacy} />
          </TabsContent>
        </Tabs>
      </Reveal>
    </div>
  );
}
