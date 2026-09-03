import { ArrowLeft, Route } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function FlightDetailNotFound() {
  return (
    <EmptyState
      action={
        <Button asChild variant="outline">
          <Link href="/flight-history">
            <ArrowLeft aria-hidden="true" />
            Return to flight history
          </Link>
        </Button>
      }
      description="The requested flight reference is invalid or no longer available."
      icon={Route}
      title="Flight record not found"
    />
  );
}
