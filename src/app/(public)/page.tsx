import type { Metadata } from "next";

import { LandingPage } from "@/features/landing";
import { getNetworkStatistics } from "@/server/flight-plans";
import { getPublishedAnnouncements, getPublishedFaqs } from "@/server/content";

export const metadata: Metadata = {
  title: "Professional Flight Simulation Network",
  description:
    "Plan flights, connect supported simulators, and build your pilot record in one calm, professional online flight simulation network.",
  alternates: { canonical: "/" },
};

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [networkStatistics, announcementResult, faqs] = await Promise.all([
    getNetworkStatistics(),
    getPublishedAnnouncements({ page: 1, pageSize: 3 }),
    getPublishedFaqs(),
  ]);
  return (
    <LandingPage
      announcements={announcementResult.items}
      faqs={faqs.slice(0, 6)}
      networkStatistics={networkStatistics}
    />
  );
}
