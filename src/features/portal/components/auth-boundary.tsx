"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

import { PortalShell } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";

import { getPortalErrorMessage } from "../lib/portal-errors";
import { toPortalIdentity } from "../lib/portal-models";
import {
  buildPortalReturnTo,
  buildPortalSignInHref,
} from "../lib/portal-redirect";
import { PortalAccessSkeleton } from "./portal-access-skeleton";
import { PortalSessionProvider } from "./portal-session-context";

export interface AuthBoundaryProps {
  children: ReactNode;
}

export interface ProtectedSessionBoundaryProps {
  children: (
    session: NonNullable<Awaited<ReturnType<typeof services.auth.getSession>>>,
  ) => ReactNode;
}

interface AuthenticatedPortalProps extends AuthBoundaryProps {
  session: NonNullable<Awaited<ReturnType<typeof services.auth.getSession>>>;
}

function PortalAccessError({
  description,
  onRetry,
}: {
  description: string;
  onRetry: () => void;
}) {
  return (
    <div className="bg-background flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl">
        <ErrorState
          description={description}
          onRetry={onRetry}
          title="Unable to open the pilot workspace"
        />
        <div className="mt-4 text-center">
          <Button asChild variant="ghost">
            <Link href="/">Return to the network home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

function AuthenticatedPortal({ children, session }: AuthenticatedPortalProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const userQuery = useQuery({
    queryFn: () => services.users.getCurrentUser(),
    queryKey: queryKeys.users.current,
  });
  const notificationQuery = useQuery({
    queryFn: () => services.notifications.getFeed(),
    queryKey: ["notifications", "feed"],
  });
  const signOutMutation = useMutation({
    mutationFn: () => services.auth.signOut(),
  });

  async function leavePortal(
    action: () => Promise<void>,
    message: string,
  ): Promise<void> {
    try {
      await action();
      queryClient.clear();
      toast.success(message);
      router.replace("/sign-in");
      router.refresh();
    } catch (error) {
      toast.error("The account action could not be completed", {
        description: getPortalErrorMessage(error),
      });
    }
  }

  if (userQuery.isPending) {
    return <PortalAccessSkeleton label="Loading your pilot profile" />;
  }

  if (userQuery.isError) {
    return (
      <PortalAccessError
        description={getPortalErrorMessage(userQuery.error)}
        onRetry={() => void userQuery.refetch()}
      />
    );
  }

  const user = userQuery.data;
  const notifications = (notificationQuery.data?.items ?? []).map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    timestampLabel: formatDistanceToNow(new Date(item.publishedAtUtc), {
      addSuffix: true,
    }),
    href: item.href,
    unread: !item.read,
  }));

  return (
    <PortalSessionProvider session={session} user={user}>
      <PortalShell
        identity={toPortalIdentity(user)}
        notifications={notifications}
        onMarkAllNotificationsRead={() => {
          void services.notifications.markAllRead().then((feed) => {
            queryClient.setQueryData(["notifications", "feed"], feed);
            toast.success("Notifications marked as read");
          });
        }}
        onSignOut={() =>
          leavePortal(
            () => signOutMutation.mutateAsync(),
            "You have been signed out",
          )
        }
      >
        {children}
      </PortalShell>
    </PortalSessionProvider>
  );
}

export function ProtectedSessionBoundary({
  children,
}: ProtectedSessionBoundaryProps) {
  const pathname = usePathname();
  const router = useRouter();
  const sessionQuery = useQuery({
    queryFn: () => services.auth.getSession(),
    queryKey: queryKeys.auth.session,
  });

  useEffect(() => {
    if (sessionQuery.data !== null) {
      return;
    }

    const search = typeof window === "undefined" ? "" : window.location.search;
    const hash = typeof window === "undefined" ? "" : window.location.hash;
    const returnTo = buildPortalReturnTo(pathname, search, hash);
    router.replace(buildPortalSignInHref(returnTo));
  }, [pathname, router, sessionQuery.data]);

  if (sessionQuery.isPending || sessionQuery.data === null) {
    return (
      <PortalAccessSkeleton
        label={
          sessionQuery.data === null
            ? "Redirecting to sign in"
            : "Restoring your pilot workspace"
        }
      />
    );
  }

  if (sessionQuery.isError) {
    return (
      <PortalAccessError
        description={getPortalErrorMessage(sessionQuery.error)}
        onRetry={() => void sessionQuery.refetch()}
      />
    );
  }

  return children(sessionQuery.data);
}

export function AuthBoundary({ children }: AuthBoundaryProps) {
  return (
    <ProtectedSessionBoundary>
      {(session) => (
        <AuthenticatedPortal session={session}>{children}</AuthenticatedPortal>
      )}
    </ProtectedSessionBoundary>
  );
}
