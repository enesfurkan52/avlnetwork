import type { Metadata } from "next";

import { FlightPlanForm } from "@/features/flight-plans";

export const metadata: Metadata = {
  title: "File flight plan",
  description:
    "Build, save, and file an operational flight plan on AVL Network.",
};

export default function FlightPlanPage() {
  return <FlightPlanForm />;
}
