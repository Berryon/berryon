import { CaretDownIcon, ImageIcon, SparkleIcon, VideoCameraIcon } from "@phosphor-icons/react";
import { type ImageModelConfig, MUSE_VIDEO_2_MODEL_ID, type VideoModelConfig } from "@repo/shared";
import { type Ref, useState } from "react";
import { useTranslation } from "react-i18next";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useMuseVideo2Promo } from "@/hooks/use-muse-video-2-promo";
import { useActiveReleaseCampaigns } from "@/hooks/use-release-campaign-launch";
import { billingEnabled, useCostLabel } from "@/lib/billing-display";
import { getModelDescriptionKey, modelMenuName } from "@/lib/model-display";
import { getModelIcon } from "@/lib/model-icons";
import { getLaunchModelIds } from "@/lib/release-campaign";
import { cn } from "@/lib/utils";
import { IMAGE_MODELS, type MediaMode, VIDEO_MODELS } from "@/stores/ai-store-constants";

export { modelMenuName };

export interface ModelOptionListProps {
  autoOption?: {
    label: string;
    onSelect: () => void;
  };
  hideMediaTabs?: boolean;
  mediaMode: MediaMode;
  currentModel: ImageModelConfig;
  currentVideoModel: VideoModelConfig;
  onModelChange: (model: ImageModelConfig) => void;
  onVideoModelChange: (model: VideoModelConfig) => void;
  onMediaModeChange: (mode: MediaMode) => void;
  onDismiss?: () => void;
  activeOptionRef?: Ref<HTMLButtonElement>;
  /**
   * Restrict the rows to these models (same media mode). The node canvas passes only the models
   * its request path can send, so it never shows a row the user cannot pick.
   */
  models?: readonly (ImageModelConfig | VideoModelConfig)[];
  /** No price without a projection of the actual request settings. */
  quoteMicroUsd?: (model: ImageModelConfig | VideoModelConfig) => number | null;
}

export function ModelOptionList({
  autoOption,
  hideMediaTabs = false,
  mediaMode,
  currentModel,
  currentVideoModel,
  onModelChange: setCurrentModel,
  onVideoModelChange: setCurrentVideoModel,
  onMediaModeChange: setMediaMode,
  onDismiss,
  activeOptionRef,
  models: modelsOverride,
  quoteMicroUsd,
}: ModelOptionListProps) {
  const { t } = useTranslation("canvas");
  const costLabel = useCostLabel(mediaMode === "video" ? "approval" : "compact");
  const promoActive = useMuseVideo2Promo();
  const isVideo = mediaMode === "video";
  const models = modelsOverride ?? (isVideo ? VIDEO_MODELS : IMAGE_MODELS);
  const activeModel = isVideo ? currentVideoModel : currentModel;
  const showMediaTabs = !hideMediaTabs;
  const mediaTabs: { value: MediaMode; label: string; icon: typeof ImageIcon }[] = [
    { value: "image", label: t("mediaMode.image"), icon: ImageIcon },
    { value: "video", label: t("mediaMode.video"), icon: VideoCameraIcon },
  ];
  // Mark every launch model, not just the window the announcement bar rotates through.
  const launchModelIds = getLaunchModelIds(useActiveReleaseCampaigns(Number.POSITIVE_INFINITY));

  return (
    <>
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
              onDismiss?.();
            }}
            className="flex w-full min-w-0 items-center gap-2.5 rounded-[8px] px-3 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
          >
            <SparkleIcon className="h-4 w-4 shrink-0" />
            <span className="min-w-0 truncate whitespace-nowrap font-medium">
              {autoOption.label}
            </span>
          </button>
        ) : null}
        {models.map((model, index) => {
          const isActive = model.id === activeModel.id;
          const promo = promoActive && model.id === MUSE_VIDEO_2_MODEL_ID;
          const isInitialFocus =
            isActive || (!models.some((m) => m.id === activeModel.id) && index === 0);
          const icon = getModelIcon(model.id, model.provider);
          const Icon = icon.Color;
          const descriptionKey = getModelDescriptionKey(model);
          const microUsd = billingEnabled ? (quoteMicroUsd?.(model) ?? null) : null;
          return (
            <button
              ref={isInitialFocus ? activeOptionRef : undefined}
              type="button"
              key={model.id}
              data-model-id={model.id}
              aria-pressed={isActive}
              aria-label={modelMenuName(model, t)}
              aria-description={
                promo ? `${t("museVideoPromo")} · ${t("museVideoPromoEnds")}` : undefined
              }
              title={promo && descriptionKey ? t(descriptionKey) : undefined}
              onClick={() => {
                if (isVideo) {
                  setCurrentVideoModel(model as (typeof VIDEO_MODELS)[number]);
                } else {
                  setCurrentModel(model as (typeof IMAGE_MODELS)[number]);
                }
                onDismiss?.();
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
                  {promo ? (
                    <span className="shrink-0 rounded bg-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-emerald-950">
                      {t("museVideoPromo")}
                    </span>
                  ) : (
                    launchModelIds.has(model.id) && (
                      <span className="shrink-0 rounded border border-border px-1 py-0.5 text-[9px] leading-none">
                        {t("newModel")}
                      </span>
                    )
                  )}
                </div>
                {descriptionKey && (
                  <div className="truncate whitespace-nowrap text-[10px] text-muted-foreground">
                    {promo ? t("museVideoPromoEnds") : t(descriptionKey)}
                  </div>
                )}
              </div>
              {microUsd !== null && (
                <span className="ml-2 flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[10px] tabular-nums text-muted-foreground">
                  {costLabel(microUsd)}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}

/**
 * Fully controlled component. All state is owned by the parent — there is
 * no more store fallback. Callers (FloatingActionBar, ChatPanelComposer)
 * are the single sources of truth for the selected model and media mode.
 */
interface ModelSelectProps {
  quoteMicroUsd?: ModelOptionListProps["quoteMicroUsd"];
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
  quoteMicroUsd,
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

  const isVideo = mediaMode === "video";
  const isIconTrigger = triggerVariant === "icon";
  const activeModel = isVideo ? currentVideoModel : currentModel;
  const activeIcon = getModelIcon(activeModel.id, activeModel.provider);
  const ActiveIcon = activeIcon.Color;
  const menuSurfaceClass =
    surface === "solid"
      ? "border-border bg-[hsl(var(--popover))] shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
      : "border-border/80 bg-popover/95 backdrop-blur-xl";

  const menu = (
    <PopoverContent
      side={placement}
      align="end"
      sideOffset={10}
      collisionPadding={12}
      style={{ zIndex: 260 }}
      aria-label={modelMenuName(activeModel, t)}
      className={cn(
        "isolate max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-24px)] overflow-y-auto rounded-[12px] border p-0 text-popover-foreground",
        menuSurfaceClass,
      )}
    >
      <ModelOptionList
        quoteMicroUsd={quoteMicroUsd}
        autoOption={autoOption}
        hideMediaTabs={hideMediaTabs}
        mediaMode={mediaMode}
        currentModel={currentModel}
        currentVideoModel={currentVideoModel}
        onModelChange={setCurrentModel}
        onVideoModelChange={setCurrentVideoModel}
        onMediaModeChange={setMediaMode}
        onDismiss={() => setOpen(false)}
      />
    </PopoverContent>
  );

  return (
    <TooltipProvider delayDuration={160}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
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
        </PopoverTrigger>
        {menu}
      </Popover>
    </TooltipProvider>
  );
}
