import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FlightDetail } from "@/features/flights";

export const metadata: Metadata = {
  title: "Flight details",
  description:
    "Review the filed route, aircraft, performance, and recorded milestones for an AVL Network flight.",
};

interface FlightDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function FlightDetailPage({
  params,
}: FlightDetailPageProps) {
  const { id } = await params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id,
    )
  ) {
    notFound();
  }

  return <FlightDetail id={id} />;
}
