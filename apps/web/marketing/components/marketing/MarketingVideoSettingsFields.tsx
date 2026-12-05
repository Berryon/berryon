import type { VideoAspectRatio, VideoResolution } from "@repo/shared";
import { useId } from "react";
import { MarketingSelect } from "@/components/ui/marketing-select";

type Props = {
  aspectRatio: VideoAspectRatio;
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
  slug: string;
  supportedAspectRatios: readonly VideoAspectRatio[];
  supportedDurations: readonly number[];
};

/** Duration / ratio / resolution parameter row of the shared video workbench. */
export function MarketingVideoSettingsFields({
  aspectRatio,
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
  slug,
  supportedAspectRatios,
  supportedDurations,
}: Props) {
  const durationFieldId = useId();
  const ratioFieldId = useId();
  const resolutionFieldId = useId();
  const hasResolution = Boolean(resolutions?.length);
  const singleResolution = resolutions?.length === 1 ? resolutions[0] : null;

  return (
    <div className={`mt-4 grid gap-2.5 text-xs ${hasResolution ? "grid-cols-3" : "grid-cols-2"}`}>
      <label className="grid gap-1.5" htmlFor={durationFieldId}>
        <span className="text-muted-foreground">{durationLabel}</span>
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
        <span className="text-muted-foreground">{ratioLabel}</span>
        <MarketingSelect
          disabled={locked}
          id={ratioFieldId}
          onValueChange={(value) => onAspectRatioChange(value as VideoAspectRatio)}
          options={supportedAspectRatios.map((value) => ({ label: value, value }))}
          value={aspectRatio}
        />
      </label>
      {singleResolution ? (
        <div className="grid gap-1.5">
          <span className="text-muted-foreground">{resolutionLabel}</span>
          <p
            className="flex h-11 items-center rounded-xl border border-input bg-muted/30 px-3 font-medium text-sm"
            data-testid={`${slug}-resolution`}
          >
            {singleResolution}
          </p>
        </div>
      ) : null}
      {hasResolution && !singleResolution && resolutions ? (
        <label className="grid gap-1.5" htmlFor={resolutionFieldId}>
          <span className="text-muted-foreground">{resolutionLabel}</span>
          <MarketingSelect
            disabled={locked}
            id={resolutionFieldId}
            onValueChange={(value) => onResolutionChange(value as VideoResolution)}
            options={resolutions.map((value) => ({ label: value, value }))}
            value={resolution ?? resolutions[0] ?? ""}
          />
        </label>
      ) : null}
    </div>
  );
}
