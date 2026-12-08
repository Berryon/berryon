import { CaretDownIcon, ImageIcon, SparkleIcon, VideoCameraIcon } from "@phosphor-icons/react";
import {
  type ImageModelConfig,
  quoteImageMicroUsd,
  quoteVideoMicroUsd,
  resolveImageOutputCount,
  type VideoModelConfig,
} from "@repo/shared";
import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useActiveReleaseCampaigns } from "@/hooks/use-release-campaign-launch";
import { useCostLabel } from "@/lib/billing-display";
import { getModelDescriptionKey } from "@/lib/model-display";
import { getModelIcon } from "@/lib/model-icons";
import { getLaunchModelIds } from "@/lib/release-campaign";
import { cn } from "@/lib/utils";
import { IMAGE_MODELS, type MediaMode, VIDEO_MODELS } from "@/stores/ai-store-constants";

const MENU_WIDTH = 320;
const MENU_GAP = 10;
const MENU_VIEWPORT_PADDING = 12;
const COMPOSER_SHELL_SELECTOR = "[data-agent-composer-shell]";

function modelMenuName(
  model: { id: string; name: string },
  translate: (key: "modelNames.klingV4LongImage") => string,
) {
  return model.id === "kling-v4-long-image" ? translate("modelNames.klingV4LongImage") : model.name;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Fully controlled component. All state is owned by the parent — there is
 * no more store fallback. Callers (FloatingActionBar, ChatPanelComposer)
 * are the single sources of truth for the selected model and media mode.
 */
interface ModelSelectProps {
  className?: string;
  placement?: "top" | "bottom";
  surface?: "glass" | "solid";
  triggerVariant?: "label" | "icon";
  autoOption?: {
    label: string;
    onSelect: () => void;
  };
  /** Hide the image/video media tabs. Used when the caller already owns media mode. */
  hideMediaTabs?: boolean;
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
  triggerVariant = "label",
  autoOption,
  hideMediaTabs = false,
  mediaMode,
  currentModel,
  currentVideoModel,
  onModelChange: setCurrentModel,
  onVideoModelChange: setCurrentVideoModel,
  onMediaModeChange: setMediaMode,
}: ModelSelectProps) {
  const { t } = useTranslation("canvas");
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const costLabel = useCostLabel();

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (ref.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const updateMenuPosition = useCallback(() => {
    const trigger = ref.current;
    if (!trigger || typeof window === "undefined") return;

    const triggerRect = trigger.getBoundingClientRect();
    const composerShell = trigger.closest(COMPOSER_SHELL_SELECTOR);
    const anchorRect =
      placement === "top" && composerShell instanceof HTMLElement
        ? composerShell.getBoundingClientRect()
        : triggerRect;
    const availableWidth = Math.max(220, window.innerWidth - MENU_VIEWPORT_PADDING * 2);
    const width = Math.min(MENU_WIDTH, availableWidth);
    const maxLeft = Math.max(
      MENU_VIEWPORT_PADDING,
      window.innerWidth - width - MENU_VIEWPORT_PADDING,
    );
    const left = clamp(triggerRect.right - width, MENU_VIEWPORT_PADDING, maxLeft);
    const availableHeight =
      placement === "top"
        ? anchorRect.top - MENU_GAP - MENU_VIEWPORT_PADDING
        : window.innerHeight - anchorRect.bottom - MENU_GAP - MENU_VIEWPORT_PADDING;

    setMenuStyle({
      position: "fixed",
      zIndex: 260,
      width,
      left,
      maxHeight: Math.max(180, availableHeight),
      overflowY: "auto",
      ...(placement === "top"
        ? { bottom: window.innerHeight - anchorRect.top + MENU_GAP }
        : { top: anchorRect.bottom + MENU_GAP }),
    });
  }, [placement]);

  useEffect(() => {
    if (!open) {
      setMenuStyle(null);
      return;
    }

    updateMenuPosition();
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [open, updateMenuPosition]);

  const isVideo = mediaMode === "video";
  const isIconTrigger = triggerVariant === "icon";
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

  const showMediaTabs = !hideMediaTabs;

  // Mark every launch model, not just the window the announcement bar rotates through.
  const launchModelIds = getLaunchModelIds(useActiveReleaseCampaigns(Number.POSITIVE_INFINITY));

  const menu =
    open && menuStyle && typeof document !== "undefined" ? (
      <div
        ref={menuRef}
        className={`isolate overflow-hidden rounded-[12px] border text-popover-foreground ${menuSurfaceClass}`}
        style={menuStyle}
      >
        {showMediaTabs ? (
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
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate whitespace-nowrap">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="p-1">
          {autoOption ? (
            <button
              type="button"
              onClick={() => {
                autoOption.onSelect();
                setOpen(false);
              }}
              className="flex w-full min-w-0 items-center gap-2.5 rounded-[8px] px-3 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
            >
              <SparkleIcon className="h-4 w-4 shrink-0" />
              <span className="min-w-0 truncate whitespace-nowrap font-medium">
                {autoOption.label}
              </span>
            </button>
          ) : null}
          {models.map((model) => {
            const isActive = model.id === activeModel.id;
            const icon = getModelIcon(model.id, model.provider);
            const Icon = icon.Color;
            const descriptionKey = getModelDescriptionKey(model);
            const microUsd = isVideo
              ? quoteVideoMicroUsd({
                  modelId: (model as VideoModelConfig).id,
                  duration: (model as VideoModelConfig).supportedDurations[0],
                }).microUsd
              : quoteImageMicroUsd({
                  modelId: (model as ImageModelConfig).id,
                  imageSize: "1K",
                  numberOfImages: resolveImageOutputCount(model as ImageModelConfig, 1),
                }).microUsd;
            return (
              <button
                type="button"
                key={model.id}
                aria-label={modelMenuName(model, t)}
                onClick={() => {
                  if (isVideo) {
                    setCurrentVideoModel(model as (typeof VIDEO_MODELS)[number]);
                  } else {
                    setCurrentModel(model as (typeof IMAGE_MODELS)[number]);
                  }
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full min-w-0 items-center gap-2.5 rounded-[8px] px-3 py-1.5 text-left text-xs transition-colors",
                  isActive
                    ? "bg-accent font-medium text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.85)]"
                    : "text-muted-foreground",
                  "hover:bg-accent/85 hover:text-foreground",
                )}
              >
                <Icon size={16} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate whitespace-nowrap font-medium">
                      {modelMenuName(model, t)}
                    </span>
                    {launchModelIds.has(model.id) && (
                      <span className="shrink-0 rounded border border-border px-1 py-0.5 text-[9px] leading-none">
                        {t("newModel")}
                      </span>
                    )}
                  </div>
                  {descriptionKey && (
                    <div className="truncate whitespace-nowrap text-[10px] text-muted-foreground">
                      {t(descriptionKey)}
                    </div>
                  )}
                </div>
                <span className="ml-2 flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[10px] tabular-nums text-muted-foreground">
                  {costLabel(microUsd)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    ) : null;

  return (
    <TooltipProvider delayDuration={160}>
      <div className={cn("relative", open && "z-260")} ref={ref}>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-label={modelMenuName(activeModel, t)}
          title={modelMenuName(activeModel, t)}
          className={cn(
            `flex h-8 min-w-0 items-center overflow-hidden rounded-[9px] text-xs transition-colors ${
              open
                ? "bg-background/95 text-foreground"
                : "bg-muted/65 text-muted-foreground hover:bg-accent/85 hover:text-foreground"
            }`,
            isIconTrigger ? "w-8 justify-center px-0" : "gap-2 px-2.5",
            className,
          )}
        >
          <ActiveIcon size={isIconTrigger ? 17 : 14} className="shrink-0" />
          {isIconTrigger ? (
            <span className="sr-only">{modelMenuName(activeModel, t)}</span>
          ) : (
            <>
              <span className="min-w-0 flex-1 truncate whitespace-nowrap text-left font-medium leading-none">
                {modelMenuName(activeModel, t)}
              </span>
              <CaretDownIcon className="h-3 w-3 shrink-0" />
            </>
          )}
        </button>

        {menu ? createPortal(menu, document.body) : null}
      </div>
    </TooltipProvider>
  );
}
