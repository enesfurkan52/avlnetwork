"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

export default function RootError({
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl items-center px-6">
      <section className="w-full rounded-2xl border border-red-400/20 bg-slate-950/70 p-8 text-center">
        <AlertTriangle
          className="mx-auto size-8 text-red-300"
          aria-hidden="true"
        />
        <h1 className="mt-5 text-2xl font-semibold text-white">
          This route encountered turbulence
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">
          Your data is safe. Retry the route to re-establish the connection.
        </p>
        <button
          className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-sky-400 px-5 text-sm font-semibold text-slate-950 transition hover:bg-sky-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
          onClick={unstable_retry}
          type="button"
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          Retry route
        </button>
      </section>
    </main>
  );
}
