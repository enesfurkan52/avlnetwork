import type { Metadata } from "next";

import { ProfilePage } from "@/features/profile";

export const metadata: Metadata = {
  title: "Pilot Profile",
  description:
    "Review your AVL Network pilot identity, private account information, flight record, and achievements.",
};

export default function ProfileRoute() {
  return <ProfilePage />;
}
