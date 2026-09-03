import { Skeleton } from "@/components/ui/skeleton";

export function AnnouncementsSkeleton() {
  return (
    <div aria-label="Loading announcements" className="space-y-6" role="status">
      <div className="border-border bg-card/50 rounded-xl border p-5">
        <Skeleton className="h-11 w-full" />
        <div className="mt-4 flex flex-wrap gap-2">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton className="h-11 w-24 rounded-full" key={index} />
          ))}
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="h-80 rounded-xl" key={index} />
        ))}
      </div>
      <span className="sr-only">Loading announcements</span>
    </div>
  );
}
