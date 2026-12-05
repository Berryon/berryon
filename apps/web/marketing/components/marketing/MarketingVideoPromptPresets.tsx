import type { VideoAspectRatio, VideoModel, VideoResolution } from "@repo/shared";
import type { MarketingVideoPreview } from "./MarketingVideoPreviewPanel";

export type MarketingVideoPromptPreset = {
  aspectRatio?: VideoAspectRatio;
  id: string;
  modelId?: VideoModel;
  preview?: MarketingVideoPreview;
  prompt: string;
  duration?: number;
  resolution?: VideoResolution;
  title: string;
};

type Props = {
  disabled: boolean;
  onSelect: (preset: MarketingVideoPromptPreset) => void;
  presets: readonly MarketingVideoPromptPreset[];
  selectedPresetId: string | undefined;
};

/** Preset chips that swap the prompt (and supported settings) of the current run. */
export function MarketingVideoPromptPresets({
  disabled,
  onSelect,
  presets,
  selectedPresetId,
}: Props) {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {presets.map((preset) => (
        <button
          className={
            preset.id === selectedPresetId
              ? "rounded-full bg-primary px-3 py-1.5 text-left text-primary-foreground text-xs"
              : "rounded-full border border-border px-3 py-1.5 text-left text-xs hover:bg-muted"
          }
          disabled={disabled}
          key={preset.id}
          onClick={() => onSelect(preset)}
          type="button"
        >
          {preset.title}
        </button>
      ))}
    </div>
  );
}
