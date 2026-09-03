"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { type ReactNode, useMemo } from "react";
import { toast } from "sonner";

import {
  PublicSessionProvider,
  type PublicSessionStatus,
} from "@/components/layout/public-session-context";
import type { PortalIdentity } from "@/components/layout/user-menu";
import type { AuthSessionDto, UserProfileDto } from "@/contracts";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";

const accountStatusLabels: Readonly<Record<string, string>> = {
  active: "Active pilot",
  pending: "Pending review",
  suspended: "Account suspended",
};

function toPublicIdentity(
  session: AuthSessionDto,
  user?: UserProfileDto,
): PortalIdentity {
  return {
    avatarUrl: user?.avatarUrl ?? null,
    displayName: user?.displayName ?? session.displayName,
    email: user?.email ?? session.email,
    pilotId: user?.pilotId ?? session.pilotId,
    role: user?.role,
    statusLabel: user
      ? (accountStatusLabels[user.accountStatus] ?? "Pilot account")
      : "Active pilot",
  };
}

export function PublicSessionShell({
  children,
  hasSessionCookie,
}: {
  children: ReactNode;
  hasSessionCookie: boolean;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const sessionQuery = useQuery({
    enabled: hasSessionCookie,
    ...(hasSessionCookie ? {} : { initialData: null }),
    queryKey: queryKeys.auth.session,
    queryFn: () => services.auth.getSession(),
    staleTime: 30_000,
  });
  const session = sessionQuery.data ?? null;
  const userQuery = useQuery({
    enabled: Boolean(session),
    queryFn: () => services.users.getCurrentUser(),
    queryKey: queryKeys.users.current,
  });
  const signOutMutation = useMutation({
    mutationFn: () => services.auth.signOut(),
  });

  const status: PublicSessionStatus = sessionQuery.isPending
    ? "loading"
    : session
      ? "authenticated"
      : "guest";
  const identity = useMemo(
    () => (session ? toPublicIdentity(session, userQuery.data) : null),
    [session, userQuery.data],
  );

  async function signOut() {
    try {
      await signOutMutation.mutateAsync();
      queryClient.setQueryData(queryKeys.auth.session, null);
      queryClient.removeQueries({ queryKey: queryKeys.users.current });
      toast.success("You have been signed out");
      router.refresh();
    } catch (error) {
      toast.error("You could not be signed out", {
        description:
          error instanceof Error
            ? error.message
            : "Please try the account action again.",
      });
    }
  }

  return (
    <PublicSessionProvider
      value={{
        identity,
        isSigningOut: signOutMutation.isPending,
        onSignOut: signOut,
        status,
      }}
    >
      {children}
    </PublicSessionProvider>
  );
}
