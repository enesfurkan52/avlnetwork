import type { Metadata } from "next";

import { StatisticsPage } from "@/features/statistics";

export const metadata: Metadata = {
  title: "Flight Statistics",
  description:
    "Review your AVL Network flight totals, monthly activity, aircraft usage, and favorite airports.",
};

export default function StatisticsRoute() {
  return <StatisticsPage />;
}
