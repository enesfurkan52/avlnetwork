import type { Metadata } from "next";

import { SettingsPage } from "@/features/settings";

export const metadata: Metadata = {
  description:
    "Manage your AVL Network profile, security, notifications, and privacy preferences.",
  title: "Account settings",
};

export default function Page() {
  return <SettingsPage />;
}
