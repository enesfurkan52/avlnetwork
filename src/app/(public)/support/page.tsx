import type { Metadata } from "next";

import { SupportPage } from "@/features/support";

export const metadata: Metadata = {
  title: "Support and Help Center",
  description:
    "Search AVL Network guidance, contact support, and record a detailed AVLpilot or website issue.",
  alternates: { canonical: "/support" },
};

export default function SupportRoute() {
  return <SupportPage />;
}
