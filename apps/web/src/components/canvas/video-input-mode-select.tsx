import { ImageIcon, ImagesIcon, ShuffleSimpleIcon } from "@phosphor-icons/react";
import type { VideoInputMode } from "@repo/shared";
import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { type GenerationParams, getAllowedVideoInputModes } from "@/lib/generation-params";
import type { VideoModelOption } from "@/stores/ai-store-constants";

export const VIDEO_INPUT_MODE_ICONS = {
  "first-frame": ImageIcon,
  "start-end": ShuffleSimpleIcon,
  reference: ImagesIcon,
} satisfies Record<VideoInputMode, typeof ImageIcon>;

export function ComposerModeTabs<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
  label,
}: {
  options: readonly { value: T; label: string; icon?: ComponentType<{ className?: string }> }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <fieldset
      disabled={disabled}
      aria-label={label}
      className="m-0 flex min-w-0 overflow-x-auto rounded-[9px] border-0 bg-muted/65 p-0.5"
    >
      {options.map(({ value: option, label: text, icon: Icon }) => (
        <button
          type="button"
          key={option}
          data-mode={option}
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          className={`flex h-7 shrink-0 items-center gap-1.5 rounded-[7px] px-2.5 text-xs font-medium transition-colors ${
            option === value
              ? "bg-background/95 text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {Icon && <Icon className="h-3.5 w-3.5" />}
          <span>{text}</span>
        </button>
      ))}
    </fieldset>
  );
}

interface VideoInputModeSelectProps {
  model: VideoModelOption;
  value: GenerationParams["videoInputMode"];
  onChange: (mode: VideoInputMode) => void;
}

export function VideoInputModeSelect({ model, value, onChange }: VideoInputModeSelectProps) {
  const { t } = useTranslation("canvas");
  const modes = getAllowedVideoInputModes(model);
  if (modes.length <= 1) return null;

  return (
    <div className="relative flex items-center gap-1.5 px-3.5 py-1.5">
      <ComposerModeTabs
        options={modes.map((mode) => ({
          value: mode,
          label: t(`actionBar.videoInputMode.${mode}`),
          icon: VIDEO_INPUT_MODE_ICONS[mode],
        }))}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}
