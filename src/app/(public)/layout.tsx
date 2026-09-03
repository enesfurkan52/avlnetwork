import { cookies } from "next/headers";

import { PublicShell } from "@/components/layout/public-shell";
import { PublicSessionShell } from "@/features/auth";
import { PublicTestAnnouncement } from "@/features/downloads";
import { authCookieNames } from "@/lib/auth-cookies";

export default async function PublicLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const hasSessionCookie =
    cookieStore.has(authCookieNames.access) ||
    cookieStore.has(authCookieNames.refresh);

  return (
    <PublicSessionShell hasSessionCookie={hasSessionCookie}>
      <PublicShell>
        {children}
        <PublicTestAnnouncement />
      </PublicShell>
    </PublicSessionShell>
  );
}
