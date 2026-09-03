export default function RootLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl items-center justify-center px-6">
      <div
        className="flex items-center gap-3 text-sm text-slate-400"
        role="status"
      >
        <span className="size-2 animate-pulse rounded-full bg-sky-400" />
        Preparing network data…
      </div>
    </main>
  );
}
