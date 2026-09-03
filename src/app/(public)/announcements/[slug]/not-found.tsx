import { Newspaper } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function AnnouncementNotFound() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
      <EmptyState
        action={
          <Button asChild>
            <Link href="/announcements">Browse current announcements</Link>
          </Button>
        }
        description="This notice may have moved, been retired, or the address may be incomplete."
        icon={Newspaper}
        title="Announcement not found"
      />
    </div>
  );
}
