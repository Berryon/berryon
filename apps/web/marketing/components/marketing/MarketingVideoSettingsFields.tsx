import type { VideoAspectRatio, VideoResolution } from "@repo/shared";
import { useId } from "react";
import { MarketingSelect } from "@/components/ui/marketing-select";

type Props = {
  aspectRatio: VideoAspectRatio;
  credits: number;
  creditsLabel: string;
  duration: number;
  durationLabel: string;
  locked: boolean;
  onAspectRatioChange: (value: VideoAspectRatio) => void;
  onDurationChange: (value: number) => void;
  onResolutionChange: (value: VideoResolution) => void;
  ratioLabel: string;
  resolution: VideoResolution | undefined;
  resolutionLabel: string;
  resolutions: readonly VideoResolution[] | undefined;
  secondsLabel: string;
  supportedAspectRatios: readonly VideoAspectRatio[];
  supportedDurations: readonly number[];
};

/** Duration / ratio / resolution / credit quote fields of the video workbench. */
export function MarketingVideoSettingsFields({
  aspectRatio,
  credits,
  creditsLabel,
  duration,
  durationLabel,
  locked,
  onAspectRatioChange,
  onDurationChange,
  onResolutionChange,
  ratioLabel,
  resolution,
  resolutionLabel,
  resolutions,
  secondsLabel,
  supportedAspectRatios,
  supportedDurations,
}: Props) {
  const durationFieldId = useId();
  const ratioFieldId = useId();
  const resolutionFieldId = useId();
  return (
    <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
      <label className="grid gap-1.5" htmlFor={durationFieldId}>
        {durationLabel}
        <MarketingSelect
          disabled={locked}
          id={durationFieldId}
          onValueChange={(value) => onDurationChange(Number(value))}
          options={supportedDurations.map((value) => ({
            label: `${value}${secondsLabel}`,
            value: String(value),
          }))}
          value={String(duration)}
        />
      </label>
      <label className="grid gap-1.5" htmlFor={ratioFieldId}>
        {ratioLabel}
        <MarketingSelect
          disabled={locked}
          id={ratioFieldId}
          onValueChange={(value) => onAspectRatioChange(value as VideoAspectRatio)}
          options={supportedAspectRatios.map((value) => ({ label: value, value }))}
          value={aspectRatio}
        />
      </label>
      {resolutions?.length ? (
        <label className="grid gap-1.5" htmlFor={resolutionFieldId}>
          {resolutionLabel}
          <MarketingSelect
            disabled={locked}
            id={resolutionFieldId}
            onValueChange={(value) => onResolutionChange(value as VideoResolution)}
            options={resolutions.map((value) => ({ label: value, value }))}
            value={resolution ?? resolutions[0] ?? ""}
          />
        </label>
      ) : null}
      <div className="grid gap-1.5 rounded-xl bg-muted/55 px-3 py-2">
        <span className="text-muted-foreground">{creditsLabel}</span>
        <strong>{credits}</strong>
      </div>
    </div>
  );
}
