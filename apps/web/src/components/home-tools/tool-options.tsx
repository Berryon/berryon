import {
  isBackgroundDirection,
  MAX_BACKGROUND_DIRECTION_LENGTH,
  type UpscaleFactor,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type BackgroundPreset = { label: string; value: string };

export function BackgroundDirection({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation("app", { keyPrefix: "homeTools" });
  const invalid = value.length > 0 && !isBackgroundDirection(value);
  const presets = t("stage.bgPresets", { returnObjects: true }) as BackgroundPreset[];

  return (
    <div className="grid gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="background-direction" className="text-xs font-semibold text-foreground">
          {t("direction")}
        </label>
        <span className="text-[11px] text-muted-foreground">{t("stage.bgPresetsLabel")}</span>
      </div>

      {Array.isArray(presets) && presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => {
            const active = value === preset.value;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => onChange(preset.value)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                  active
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border/80 bg-muted/40 text-muted-foreground hover:border-border hover:bg-accent/60 hover:text-foreground",
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      )}

      <Input
        id="background-direction"
        value={value}
        aria-invalid={invalid}
        aria-describedby="background-help"
        maxLength={MAX_BACKGROUND_DIRECTION_LENGTH}
        placeholder={t("example")}
        onChange={(event) => onChange(event.target.value)}
      />
      <p
        id="background-help"
        className={cn("text-xs", invalid ? "text-destructive" : "text-muted-foreground")}
      >
        {invalid ? t("invalid") : t("colorNote")}
      </p>
    </div>
  );
}

export function UpscaleSettings({
  value,
  onChange,
}: {
  value: UpscaleFactor;
  onChange: (value: UpscaleFactor) => void;
}) {
  const { t } = useTranslation("app", { keyPrefix: "homeTools" });
  const options: Array<{ factor: UpscaleFactor; title: string; desc: string }> = [
    { factor: "x2", title: t("stage.upscale2xTitle"), desc: t("stage.upscale2xDesc") },
    { factor: "x4", title: t("stage.upscale4xTitle"), desc: t("stage.upscale4xDesc") },
  ];

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-xs font-semibold text-foreground">{t("factor")}</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map((option) => {
          const selected = value === option.factor;
          return (
            <button
              key={option.factor}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.factor)}
              className={cn(
                "flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition-colors",
                selected
                  ? "border-primary bg-primary/8 text-foreground shadow-2xs"
                  : "border-border/80 bg-card/50 text-muted-foreground hover:border-border hover:bg-accent/40 hover:text-foreground",
              )}
            >
              <span className="text-xs font-semibold text-foreground">{option.title}</span>
              <span className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                {option.desc}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
