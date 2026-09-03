import type { Metadata } from "next";
import { Suspense } from "react";

import { PageContainer } from "@/components/layout";
import { PageHeader } from "@/components/ui/page-header";
import {
  AnnouncementsExplorer,
  AnnouncementsSkeleton,
} from "@/features/announcements";

export const metadata: Metadata = {
  title: "Announcements",
  description:
    "Read AVL Network operations briefings, AVLpilot release notes, maintenance notices, and community updates.",
  alternates: { canonical: "/announcements" },
};

export default function AnnouncementsPage() {
  return (
    <PageContainer>
      <PageHeader
        description="Operational briefings, AVLpilot releases, planned maintenance, and community dispatches from across the network."
        eyebrow="Dispatch desk"
        title="Network announcements"
      />

      <div className="mt-8">
        <Suspense fallback={<AnnouncementsSkeleton />}>
          <AnnouncementsExplorer />
        </Suspense>
      </div>
    </PageContainer>
  );
}
