import type { MetadataRoute } from "next";

import { PublicationStatus } from "@/generated/prisma/client";
import { getDatabase } from "@/server/db";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = "https://aviation-lounge.com";
  const pages = [
    "",
    "/announcements",
    "/downloads",
    "/rules",
    "/support",
    "/docs",
    "/security",
    "/privacy",
    "/terms",
  ];
  const announcements = await getDatabase().announcement.findMany({
    where: {
      status: PublicationStatus.PUBLISHED,
      publishedAt: { lte: new Date() },
    },
    select: { slug: true, updatedAt: true },
  });
  return [
    ...pages.map((path) => ({
      url: `${base}${path}`,
      changeFrequency: path === "" ? ("weekly" as const) : ("monthly" as const),
      priority: path === "" ? 1 : 0.7,
    })),
    ...announcements.map((announcement) => ({
      url: `${base}/announcements/${announcement.slug}`,
      lastModified: announcement.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
