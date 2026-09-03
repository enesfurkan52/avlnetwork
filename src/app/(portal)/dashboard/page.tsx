import type { Metadata } from "next";

import { DashboardOverview } from "@/features/dashboard";

export const metadata: Metadata = {
  title: "Pilot Dashboard",
  description:
    "Review your AVL Network pilot identity, flight activity, operational notices, and next actions.",
};

export default function DashboardPage() {
  return <DashboardOverview />;
}
