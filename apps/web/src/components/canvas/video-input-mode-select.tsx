import { ImageIcon, ImagesIcon, ShuffleSimpleIcon } from "@phosphor-icons/react";
import type { VideoInputMode } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { type GenerationParams, getAllowedVideoInputModes } from "@/lib/generation-params";
import type { VideoModelOption } from "@/stores/ai-store-constants";

const MODE_ICONS = {
  "first-frame": ImageIcon,
  "start-end": ShuffleSimpleIcon,
  reference: ImagesIcon,
} satisfies Record<VideoInputMode, typeof ImageIcon>;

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
      <div className="flex rounded-[9px] bg-muted/65 p-0.5">
        {modes.map((mode) => {
          const Icon = MODE_ICONS[mode];
          const active = mode === value;
          return (
            <button
              type="button"
              key={mode}
              onClick={() => onChange(mode)}
              className={`flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-background/95 text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t(`actionBar.videoInputMode.${mode}`)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
