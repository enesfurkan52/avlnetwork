import { ArrowLeft, Compass } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl items-center px-6 py-20">
      <section className="w-full text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-sky-300/20 bg-sky-300/10 text-sky-300">
          <Compass className="size-6" aria-hidden="true" />
        </div>
        <p className="mt-7 font-mono text-xs font-semibold tracking-[0.22em] text-sky-300">
          ROUTE 404
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          This waypoint is not in the network
        </h1>
        <p className="mx-auto mt-4 max-w-lg text-base leading-7 text-slate-400">
          The route may have moved or the address may be incomplete. Return to
          the AVL Network home page to continue.
        </p>
        <Link
          className="mt-8 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-sky-300 px-5 text-sm font-semibold text-slate-950 transition hover:bg-sky-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
          href="/"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Return home
        </Link>
      </section>
    </main>
  );
}
