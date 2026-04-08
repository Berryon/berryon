import { getModelIcon } from "@/lib/model-icons";
import { cn } from "@/lib/utils";
import { IMAGE_MODELS, type MediaMode, VIDEO_MODELS, useAIStore } from "@/stores/use-ai-store";
import { CaretDownIcon, ImageIcon, VideoCameraIcon } from "@phosphor-icons/react";
import {
  type ImageModelConfig,
  type VideoModelConfig,
  quoteImageCredits,
  quoteVideoCredits,
} from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

/** Controlled props for external state management (e.g., Chat Panel) */
interface ModelSelectControlledProps {
  className?: string;
  mediaMode?: MediaMode;
  currentModel?: ImageModelConfig;
  currentVideoModel?: VideoModelConfig;
  onModelChange?: (model: ImageModelConfig) => void;
  onVideoModelChange?: (model: VideoModelConfig) => void;
  onMediaModeChange?: (mode: MediaMode) => void;
}

export function ModelSelect({
  className,
  mediaMode: controlledMediaMode,
  currentModel: controlledModel,
  currentVideoModel: controlledVideoModel,
  onModelChange,
  onVideoModelChange,
  onMediaModeChange,
}: ModelSelectControlledProps) {
  const { t } = useTranslation("canvas");
  const storeState = useAIStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Use controlled props if provided, otherwise fall back to store
  const mediaMode = controlledMediaMode ?? storeState.mediaMode;
  const currentModel = controlledModel ?? storeState.currentModel;
  const currentVideoModel = controlledVideoModel ?? storeState.currentVideoModel;
  const setCurrentModel = onModelChange ?? storeState.setCurrentModel;
  const setCurrentVideoModel = onVideoModelChange ?? storeState.setCurrentVideoModel;
  const setMediaMode = onMediaModeChange ?? storeState.setMediaMode;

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

  const mediaTabs: { value: MediaMode; label: string; icon: typeof ImageIcon }[] = [
    { value: "image", label: t("mediaMode.image"), icon: ImageIcon },
    { value: "video", label: t("mediaMode.video"), icon: VideoCameraIcon },
  ];

  return (
    <div className="relative" ref={ref}>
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
        <div className="absolute bottom-full right-0 z-50 mb-3 min-w-[240px] rounded-[12px] border border-border/80 bg-popover/95 backdrop-blur-xl">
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
            {models.map((model) => {
              const isActive = model.id === activeModel.id;
              const icon = getModelIcon(model.id, model.provider);
              const Icon = icon.Color;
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
                    <div className="text-[10px] text-muted-foreground">{model.description}</div>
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
