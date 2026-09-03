import type { ReactNode } from "react";

import { RadarAuthBoundary } from "@/features/radar";

import "maplibre-gl/dist/maplibre-gl.css";

export default function RadarLayout({ children }: { children: ReactNode }) {
  return <RadarAuthBoundary>{children}</RadarAuthBoundary>;
}
