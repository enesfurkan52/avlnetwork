import { PageContainer } from "@/components/layout";
import { Skeleton } from "@/components/ui/skeleton";

export default function AnnouncementLoading() {
  return (
    <PageContainer aria-label="Loading announcement" role="status">
      <Skeleton className="h-10 w-40" />
      <div className="mt-10 max-w-4xl space-y-4">
        <Skeleton className="h-6 w-32 rounded-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-4/5" />
        <Skeleton className="mt-5 h-6 w-3/4" />
      </div>
      <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="space-y-4">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-5/6" />
        </div>
        <Skeleton className="h-52 rounded-xl" />
      </div>
      <span className="sr-only">Loading announcement</span>
    </PageContainer>
  );
}
