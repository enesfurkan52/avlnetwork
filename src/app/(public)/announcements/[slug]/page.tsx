import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AnnouncementDetail } from "@/features/announcements";
import {
  getPublishedAnnouncement,
  getPublishedAnnouncements,
} from "@/server/content";
import { HttpProblem } from "@/server/http";

interface AnnouncementPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: AnnouncementPageProps): Promise<Metadata> {
  const { slug } = await params;
  const announcement = await getPublishedAnnouncement(slug).catch(() => null);

  if (!announcement) {
    return {
      robots: { follow: false, index: false },
      title: "Announcement not found",
    };
  }

  return {
    description: announcement.excerpt,
    title: announcement.title,
    alternates: { canonical: `/announcements/${announcement.slug}` },
  };
}

export default async function AnnouncementPage({
  params,
}: AnnouncementPageProps) {
  const { slug } = await params;
  let announcement;
  try {
    announcement = await getPublishedAnnouncement(slug);
  } catch (error) {
    if (error instanceof HttpProblem && error.status === 404) notFound();
    throw error;
  }
  const related = (
    await getPublishedAnnouncements({
      page: 1,
      pageSize: 3,
      category: announcement.category,
    })
  ).items
    .filter((candidate) => candidate.id !== announcement.id)
    .slice(0, 2);

  return <AnnouncementDetail announcement={announcement} related={related} />;
}
