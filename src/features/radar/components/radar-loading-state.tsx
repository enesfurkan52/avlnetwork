import { LoaderCircle, Radar } from "lucide-react";

export function RadarLoadingState() {
  return (
    <div className="bg-background flex h-dvh items-center justify-center">
      <div className="text-center">
        <span className="bg-primary/10 text-primary mx-auto flex size-14 items-center justify-center rounded-2xl">
          <Radar className="size-7" />
        </span>
        <h1 className="mt-4 text-lg font-semibold">AVIATION LOUNGE RADAR</h1>
        <p className="text-muted-foreground mt-1 flex items-center gap-2 text-sm">
          <LoaderCircle className="size-4 animate-spin" />
          Preparing the live map
        </p>
      </div>
    </div>
  );
}
