import {
  ClipboardCopy,
  Compass,
  Crosshair,
  List,
  RotateCcw,
  Share2,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useMessageCopy } from "@/i18n/message-copy";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { RadarFilters } from "../panels/radar-filters";
import { RadarSettings } from "../panels/radar-settings";
import { RadarWeather } from "../panels/radar-weather";
import type {
  RadarFilterState,
  RadarSettings as SettingsType,
  RadarWeatherLoadState,
  RadarWeatherSettings,
} from "../types/radar";

export type RadarLeftPanel = "filters" | "list" | "weather";

function Action({
  label,
  onClick,
  active = false,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  children: React.ReactNode;
}) {
  const l = useMessageCopy();
  const localizedLabel = l(label);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-pressed={active}
          aria-label={localizedLabel}
          onClick={onClick}
          size="icon"
          variant={active ? "default" : "outline"}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="right">{localizedLabel}</TooltipContent>
    </Tooltip>
  );
}

export function RadarToolbar({
  activeLeftPanel,
  filters,
  onCopyPosition,
  onFilters,
  onFit,
  onLeftPanelChange,
  onResetBearing,
  onResetView,
  onSettings,
  onShare,
  settings,
  weatherConfigured,
  weatherLoadState,
  weatherSettings,
  onWeather,
  onWeatherRetry,
}: {
  activeLeftPanel: RadarLeftPanel | null;
  filters: RadarFilterState;
  onCopyPosition: () => void;
  onFilters: (filters: RadarFilterState) => void;
  onFit: () => void;
  onLeftPanelChange: (panel: RadarLeftPanel | null) => void;
  onResetBearing: () => void;
  onResetView: () => void;
  onSettings: (settings: SettingsType) => void;
  onShare: () => void;
  settings: SettingsType;
  weatherConfigured: boolean;
  weatherLoadState: RadarWeatherLoadState;
  weatherSettings: RadarWeatherSettings;
  onWeather: (settings: RadarWeatherSettings) => void;
  onWeatherRetry: () => void;
}) {
  const l = useMessageCopy();
  return (
    <div
      aria-label={l("Radar tools")}
      className="absolute top-16 left-3 z-30 flex w-11 flex-col gap-2"
      role="toolbar"
    >
      <Action
        label={
          activeLeftPanel === "list"
            ? "Close online aircraft list"
            : "Open online aircraft list"
        }
        onClick={() =>
          onLeftPanelChange(activeLeftPanel === "list" ? null : "list")
        }
      >
        <List />
      </Action>
      <RadarFilters
        filters={filters}
        onChange={onFilters}
        onOpenChange={(open) =>
          onLeftPanelChange(
            open
              ? "filters"
              : activeLeftPanel === "filters"
                ? null
                : activeLeftPanel,
          )
        }
        open={activeLeftPanel === "filters"}
      />
      <RadarWeather
        configured={weatherConfigured}
        loadState={weatherLoadState}
        onChange={onWeather}
        onOpenChange={(open) =>
          onLeftPanelChange(
            open
              ? "weather"
              : activeLeftPanel === "weather"
                ? null
                : activeLeftPanel,
          )
        }
        onRetry={onWeatherRetry}
        open={activeLeftPanel === "weather"}
        settings={weatherSettings}
      />
      <RadarSettings onChange={onSettings} settings={settings} />
      <div className="bg-border my-0.5 h-px" />
      <Action label="Fit all visible aircraft" onClick={onFit}>
        <Crosshair />
      </Action>
      <Action label="Reset map view" onClick={onResetView}>
        <RotateCcw />
      </Action>
      <Action label="Reset bearing and pitch" onClick={onResetBearing}>
        <Compass />
      </Action>
      <Action
        label="Copy current map position"
        onClick={() => {
          onCopyPosition();
          toast.success(l("Map position copied"));
        }}
      >
        <ClipboardCopy />
      </Action>
      <Action label="Share current map URL" onClick={onShare}>
        <Share2 />
      </Action>
    </div>
  );
}
