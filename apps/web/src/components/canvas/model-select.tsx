import { getModelDescriptionKey } from "@/lib/model-display";
import { getModelIcon } from "@/lib/model-icons";
import { cn } from "@/lib/utils";
import { IMAGE_MODELS, type MediaMode, VIDEO_MODELS } from "@/stores/ai-store-constants";
import { CaretDownIcon, ImageIcon, SparkleIcon, VideoCameraIcon } from "@phosphor-icons/react";
import {
  type ImageModelConfig,
  type VideoModelConfig,
  quoteImageCredits,
  quoteVideoCredits,
} from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

/**
 * Fully controlled component. All state is owned by the parent — there is
 * no more store fallback. Callers (FloatingActionBar, ChatPanelComposer)
 * are the single sources of truth for the selected model and media mode.
 */
interface ModelSelectProps {
  className?: string;
  placement?: "top" | "bottom";
  surface?: "glass" | "solid";
  autoOption?: {
    label: string;
    onSelect: () => void;
  };
  mediaMode: MediaMode;
  currentModel: ImageModelConfig;
  currentVideoModel: VideoModelConfig;
  onModelChange: (model: ImageModelConfig) => void;
  onVideoModelChange: (model: VideoModelConfig) => void;
  onMediaModeChange: (mode: MediaMode) => void;
}

export function ModelSelect({
  className,
  placement = "top",
  surface = "glass",
  autoOption,
  mediaMode,
  currentModel,
  currentVideoModel,
  onModelChange: setCurrentModel,
  onVideoModelChange: setCurrentVideoModel,
  onMediaModeChange: setMediaMode,
}: ModelSelectProps) {
  const { t } = useTranslation("canvas");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isVideo = mediaMode === "video";
  const models = isVideo ? VIDEO_MODELS : IMAGE_MODELS;
  const activeModel = isVideo ? currentVideoModel : currentModel;
  const activeIcon = getModelIcon(activeModel.id, activeModel.provider);
  const ActiveIcon = activeIcon.Color;
  const menuSurfaceClass =
    surface === "solid"
      ? "border-border bg-[hsl(var(--popover))] shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
      : "border-border/80 bg-popover/95 backdrop-blur-xl";

  const mediaTabs: { value: MediaMode; label: string; icon: typeof ImageIcon }[] = [
    { value: "image", label: t("mediaMode.image"), icon: ImageIcon },
    { value: "video", label: t("mediaMode.video"), icon: VideoCameraIcon },
  ];

  return (
    <div className={cn("relative", open && "z-[260]")} ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={cn(
          `flex h-8 items-center gap-2 rounded-[9px] px-2.5 text-xs transition-colors ${
            open
              ? "bg-background/95 text-foreground"
              : "bg-muted/65 text-muted-foreground hover:bg-accent/85 hover:text-foreground"
          }`,
          className,
        )}
      >
        <ActiveIcon size={14} />
        <span className="font-medium">{activeModel.name}</span>
        <CaretDownIcon className="h-3 w-3" />
      </button>

      {open && (
        <div
          className={`isolate absolute right-0 z-[260] min-w-[240px] overflow-hidden rounded-[12px] border text-popover-foreground ${menuSurfaceClass} ${
            placement === "top" ? "bottom-full mb-3" : "top-full mt-3"
          }`}
        >
          {/* Image / Video tab switcher */}
          <div className="border-b border-border/60 p-1.5">
            <div className="flex items-center rounded-[9px] bg-muted/55 p-0.5 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.6)]">
              {mediaTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = mediaMode === tab.value;
                return (
                  <button
                    type="button"
                    key={tab.value}
                    onClick={() => setMediaMode(tab.value)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors ${
                      isActive
                        ? "bg-background/95 text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Model list */}
          <div className="p-1">
            {autoOption ? (
              <button
                type="button"
                onClick={() => {
                  autoOption.onSelect();
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-[8px] px-3 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
              >
                <SparkleIcon className="h-4 w-4 shrink-0" />
                <span className="font-medium">{autoOption.label}</span>
              </button>
            ) : null}
            {models.map((model) => {
              const isActive = model.id === activeModel.id;
              const icon = getModelIcon(model.id, model.provider);
              const Icon = icon.Color;
              const descriptionKey = getModelDescriptionKey(model);
              const credits = isVideo
                ? quoteVideoCredits({
                    modelId: (model as VideoModelConfig).id,
                    duration: (model as VideoModelConfig).supportedDurations[0],
                  }).finalCredits
                : quoteImageCredits({
                    modelId: (model as ImageModelConfig).id,
                    imageSize: "1K",
                    numberOfImages: 1,
                  }).finalCredits;
              return (
                <button
                  type="button"
                  key={model.id}
                  onClick={() => {
                    if (isVideo) {
                      setCurrentVideoModel(model as (typeof VIDEO_MODELS)[number]);
                    } else {
                      setCurrentModel(model as (typeof IMAGE_MODELS)[number]);
                    }
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-[8px] px-3 py-1.5 text-left text-xs transition-colors ${
                    isActive
                      ? "bg-accent font-medium text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.85)]"
                      : "text-muted-foreground hover:bg-accent/85 hover:text-foreground"
                  }`}
                >
                  <Icon size={16} className="shrink-0" />
                  <div className="flex-1">
                    <div className="font-medium">{model.name}</div>
                    {descriptionKey && (
                      <div className="text-[10px] text-muted-foreground">{t(descriptionKey)}</div>
                    )}
                  </div>
                  <span className="ml-2 text-[10px] text-muted-foreground">
                    {credits} {t("settings.creditsSuffix")}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
