"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function PortalError({ reset }: { reset: () => void }) {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-3xl items-center px-4 py-12 sm:px-6">
      <ErrorState
        className="w-full"
        description="The current portal view encountered an unexpected error. Your locally saved pilot data is unchanged."
        onRetry={reset}
        title="The workspace view could not be displayed"
      />
    </div>
  );
}
