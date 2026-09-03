import type { Metadata } from "next";

import { RadarClient } from "@/features/radar";

export const metadata: Metadata = {
  title: "AVIATION LOUNGE RADAR",
  description: "Explore live AVL Network flight activity.",
};

export default function RadarPage() {
  return <RadarClient />;
}
