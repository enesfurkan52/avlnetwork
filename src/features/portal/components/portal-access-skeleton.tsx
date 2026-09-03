import { Brand } from "@/components/brand";
import { Skeleton } from "@/components/ui/skeleton";

export interface PortalAccessSkeletonProps {
  label?: string;
}

export function PortalAccessSkeleton({
  label = "Restoring your pilot workspace",
}: PortalAccessSkeletonProps) {
  return (
    <div
      aria-busy="true"
      aria-label={label}
      className="bg-background text-foreground flex min-h-dvh"
      role="status"
    >
      <aside className="border-border bg-card/60 hidden w-64 shrink-0 border-r p-5 lg:block">
        <Brand href={null} />
        <div className="mt-10 space-y-7">
          {Array.from({ length: 2 }, (_, groupIndex) => (
            <div className="space-y-3" key={groupIndex}>
              <Skeleton className="h-3 w-20" />
              {Array.from({ length: 3 }, (_, itemIndex) => (
                <Skeleton className="h-11 w-full rounded-lg" key={itemIndex} />
              ))}
            </div>
          ))}
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="border-border flex h-18 items-center justify-between border-b px-4 sm:px-6 lg:px-8">
          <Skeleton className="h-4 w-32" />
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <Skeleton className="h-10 w-28 rounded-lg" />
          </div>
        </div>
        <div className="mx-auto w-full max-w-[96rem] space-y-7 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-9">
          <div className="space-y-3">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-10 w-full max-w-md" />
            <Skeleton className="h-5 w-full max-w-xl" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton className="h-36 rounded-xl" key={index} />
            ))}
          </div>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(20rem,0.8fr)]">
            <Skeleton className="h-96 rounded-xl" />
            <Skeleton className="h-96 rounded-xl" />
          </div>
        </div>
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}
