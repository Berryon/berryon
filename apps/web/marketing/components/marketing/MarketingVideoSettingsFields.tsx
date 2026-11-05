import type { VideoAspectRatio, VideoResolution } from "@repo/shared";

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
  return (
    <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
      <label className="grid gap-1.5">
        {durationLabel}
        <select
          className="h-10 rounded-xl border border-input bg-background px-3"
          disabled={locked}
          onChange={(event) => onDurationChange(Number(event.currentTarget.value))}
          value={duration}
        >
          {supportedDurations.map((value) => (
            <option key={value} value={value}>
              {value}
              {secondsLabel}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5">
        {ratioLabel}
        <select
          className="h-10 rounded-xl border border-input bg-background px-3"
          disabled={locked}
          onChange={(event) => onAspectRatioChange(event.currentTarget.value as VideoAspectRatio)}
          value={aspectRatio}
        >
          {supportedAspectRatios.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </label>
      {resolutions?.length ? (
        <label className="grid gap-1.5">
          {resolutionLabel}
          <select
            className="h-10 rounded-xl border border-input bg-background px-3"
            disabled={locked}
            onChange={(event) => onResolutionChange(event.currentTarget.value as VideoResolution)}
            value={resolution}
          >
            {resolutions.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="grid gap-1.5 rounded-xl bg-muted/55 px-3 py-2">
        <span className="text-muted-foreground">{creditsLabel}</span>
        <strong>{credits}</strong>
      </div>
    </div>
  );
}
