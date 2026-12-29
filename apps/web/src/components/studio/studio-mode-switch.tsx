import { cn } from "@/lib/utils";
import type { StudioComposerMode, StudioLocale, StudioLocalizedText } from "./studio-models";

const MODE_LABELS: Record<StudioComposerMode, StudioLocalizedText> = {
  video: { en: "Video", "zh-CN": "视频" },
  image: { en: "Image", "zh-CN": "图片" },
  agent: { en: "Agent", "zh-CN": "Agent" },
};

export function StudioModeSwitch({
  locale,
  modes,
  value,
  onChange,
}: {
  locale: StudioLocale;
  modes: readonly StudioComposerMode[];
  value: StudioComposerMode;
  onChange: (mode: StudioComposerMode) => void;
}) {
  return (
    <fieldset
      aria-label={locale === "zh-CN" ? "创作类型" : "Creation type"}
      className="inline-flex h-8 items-center rounded-lg bg-white/[0.06] p-0.5"
    >
      {modes.map((mode) => (
        <button
          key={mode}
          type="button"
          data-studio-mode={mode}
          aria-pressed={value === mode}
          onClick={() => onChange(mode)}
          className={cn(
            "h-7 rounded-md px-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
            value === mode
              ? "bg-white/15 text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {MODE_LABELS[mode][locale]}
        </button>
      ))}
    </fieldset>
  );
}
