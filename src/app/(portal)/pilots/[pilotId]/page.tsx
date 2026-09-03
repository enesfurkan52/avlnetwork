import type { Metadata } from "next";

import { PublicPilotProfilePage } from "@/features/profile/public-pilot-profile-page";

export const metadata: Metadata = {
  title: "Pilot Profile",
  description:
    "Review a discoverable AVL Network pilot profile and permitted flight statistics.",
};

export default async function PublicPilotProfileRoute({
  params,
}: {
  params: Promise<{ pilotId: string }>;
}) {
  const { pilotId } = await params;
  return <PublicPilotProfilePage pilotId={pilotId} />;
}
