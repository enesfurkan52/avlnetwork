import type { Metadata } from "next";

import { DownloadsPage } from "@/features/downloads";

export const metadata: Metadata = {
  title: "Download AVLpilot and AVLxPilot",
  description:
    "Download AVLpilot for Microsoft Flight Simulator on Windows or Linux, or AVLxPilot for X-Plane 11 and 12 on Windows x64.",
  alternates: { canonical: "/downloads" },
};

export default function DownloadsRoute() {
  return <DownloadsPage />;
}
