import type { ImageModelConfig, ImageSize, MidjourneyOptions } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Switch } from "@/components/ui/switch";

export function getMidjourneySettingsVisibility(
  model: ImageModelConfig,
  hasReferenceImages: boolean,
) {
  return {
    hd: model.supportsHd === true,
    raw: model.supportsRaw === true,
    referenceStrength: model.supportsReferenceStrength === true && hasReferenceImages,
  };
}

export function updateMidjourneyHd(
  options: MidjourneyOptions,
  enabled: boolean,
): { options: MidjourneyOptions; imageSize: ImageSize } {
  return {
    options: { ...options, hd: enabled },
    imageSize: enabled ? "2K" : "1K",
  };
}

function Toggle({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-4">
      <span className="text-xs font-medium text-foreground">{label}</span>
      <Switch checked={checked} aria-label={label} onCheckedChange={onChange} />
    </div>
  );
}

interface MidjourneySettingsProps {
  currentModel: ImageModelConfig;
  options: MidjourneyOptions;
  setOptions: (options: MidjourneyOptions) => void;
  setImageSize: (size: ImageSize) => void;
  hasReferenceImages: boolean;
}

export function MidjourneySettings({
  currentModel,
  options,
  setOptions,
  setImageSize,
  hasReferenceImages,
}: MidjourneySettingsProps) {
  const { t } = useTranslation("canvas");
  const visible = getMidjourneySettingsVisibility(currentModel, hasReferenceImages);

  return (
    <div className="border-t border-border/80 px-3.5 py-3">
      <div className="mb-1 flex items-center justify-between gap-3">
        <p className="text-[11px] font-medium uppercase text-muted-foreground/80">
          {t("settings.midjourney")}
        </p>
        <span className="text-[10px] text-muted-foreground">
          {t("settings.midjourneyOutputs", { count: currentModel.fixedOutputCount ?? 4 })}
        </span>
      </div>
      {visible.hd ? (
        <Toggle
          checked={options.hd}
          label={t("settings.midjourneyHd")}
          onChange={(enabled) => {
            const next = updateMidjourneyHd(options, enabled);
            setOptions(next.options);
            setImageSize(next.imageSize);
          }}
        />
      ) : null}
      {visible.raw ? (
        <Toggle
          checked={options.raw}
          label={t("settings.midjourneyRaw")}
          onChange={(raw) => setOptions({ ...options, raw })}
        />
      ) : null}
      {visible.referenceStrength ? (
        <div className="mt-1 border-t border-border/60 pt-3">
          <div className="mb-2 flex items-center justify-between gap-3">
            <label
              htmlFor="midjourney-reference-strength"
              className="text-xs font-medium text-foreground"
            >
              {t("settings.midjourneyReferenceStrength")}
            </label>
            <span className="min-w-7 text-right text-xs tabular-nums text-muted-foreground">
              {options.referenceStrength.toFixed(1)}
            </span>
          </div>
          <input
            id="midjourney-reference-strength"
            type="range"
            min={0}
            max={3}
            step={0.1}
            value={options.referenceStrength}
            onChange={(event) =>
              setOptions({ ...options, referenceStrength: Number(event.target.value) })
            }
            className="h-1.5 w-full cursor-pointer accent-primary"
          />
        </div>
      ) : null}
    </div>
  );
}
