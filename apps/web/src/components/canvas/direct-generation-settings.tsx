import { CaretDownIcon, CaretLeftIcon, CaretRightIcon, SlidersIcon } from "@phosphor-icons/react";
import type {
  AspectRatio,
  ImageBackground,
  ImageQuality,
  ImageSize,
  MidjourneyOptions,
  VideoAspectRatio,
  VideoResolution,
} from "@repo/shared";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCostLabel } from "@/lib/billing-display";
import { clampVideoParamsForModel } from "@/lib/generation-params";
import { getModelIcon } from "@/lib/model-icons";
import { isVideoModelIdAvailable, useFreshVideoModelConfig } from "@/lib/video-model-catalog";
import type { MediaMode } from "@/stores/ai-store-constants";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useAgentVideoModelCatalogSync } from "@/stores/video-model-catalog-sync";
import { ModelOptionList, type ModelOptionListProps, modelMenuName } from "./model-select";
import { SettingsPanel } from "./settings-panel";

/**
 * A compact popover keeps direct image/video settings from growing the composer.
 * It reuses the canvas SettingsPanel, with state in useAgentStore and per-project
 * persistence via writeDirectGenerationPreferences.
 */
export function DirectGenerationSettings({
  mediaMode,
  hasReferenceImages = false,
  referenceCount = 0,
  approvedMicroUsd,
  quoteMicroUsd,
}: {
  mediaMode: MediaMode;
  approvedMicroUsd?: number;
  quoteMicroUsd?: ModelOptionListProps["quoteMicroUsd"];
  hasReferenceImages?: boolean;
  referenceCount?: number;
}) {
  const { t } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const projectId = useAIStore((s) => s.projectId);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"settings" | "model">("settings");
  const modelTriggerRef = useRef<HTMLButtonElement>(null);
  const activeOptionRef = useRef<HTMLButtonElement>(null);
  const wasModelViewRef = useRef(false);

  useLayoutEffect(() => {
    if (!open) {
      wasModelViewRef.current = false;
      return;
    }
    if (view === "model") {
      wasModelViewRef.current = true;
      activeOptionRef.current?.focus({ preventScroll: true });
      return;
    }
    if (wasModelViewRef.current) {
      wasModelViewRef.current = false;
      modelTriggerRef.current?.focus({ preventScroll: true });
    }
  }, [open, view]);

  useAgentVideoModelCatalogSync();
  const directImageModel = useAgentStore((s) => s.directImageModel);
  const storedDirectVideoModel = useAgentStore((s) => s.directVideoModel);
  const directVideoModel = useFreshVideoModelConfig(storedDirectVideoModel);
  const directImageAspectRatio = useAgentStore((s) => s.directImageAspectRatio);
  const directImageSize = useAgentStore((s) => s.directImageSize);
  const directImageCount = useAgentStore((s) => s.directImageCount);
  const directImageQuality = useAgentStore((s) => s.directImageQuality);
  const directImageBackground = useAgentStore((s) => s.directImageBackground);
  const directImageWidth = useAgentStore((s) => s.directImageWidth);
  const directImageHeight = useAgentStore((s) => s.directImageHeight);
  const directMidjourneyOptions = useAgentStore((s) => s.directMidjourneyOptions);
  const directLongImageSkill = useAgentStore((s) => s.directLongImageSkill);
  const directLongImageLength = useAgentStore((s) => s.directLongImageLength);
  const directWebpageRole = useAgentStore((s) => s.directWebpageRole);
  const directVideoAspectRatio = useAgentStore((s) => s.directVideoAspectRatio);
  const directVideoDuration = useAgentStore((s) => s.directVideoDuration);
  const directVideoInputMode = useAgentStore((s) => s.directVideoInputMode);
  const directVideoResolution = useAgentStore((s) => s.directVideoResolution);

  const setDirectImageModel = useAgentStore((s) => s.setDirectImageModel);
  const setDirectVideoModel = useAgentStore((s) => s.setDirectVideoModel);
  const setDirectImageAspectRatio = useAgentStore((s) => s.setDirectImageAspectRatio);
  const setDirectImageSize = useAgentStore((s) => s.setDirectImageSize);
  const setDirectImageCount = useAgentStore((s) => s.setDirectImageCount);
  const setDirectImageQuality = useAgentStore((s) => s.setDirectImageQuality);
  const setDirectImageBackground = useAgentStore((s) => s.setDirectImageBackground);
  const setDirectImageDimensions = useAgentStore((s) => s.setDirectImageDimensions);
  const setDirectMidjourneyOptions = useAgentStore((s) => s.setDirectMidjourneyOptions);
  const setDirectLongImageSkill = useAgentStore((s) => s.setDirectLongImageSkill);
  const setDirectLongImageLength = useAgentStore((s) => s.setDirectLongImageLength);
  const setDirectWebpageRole = useAgentStore((s) => s.setDirectWebpageRole);
  const setDirectVideoAspectRatio = useAgentStore((s) => s.setDirectVideoAspectRatio);
  const setDirectVideoDuration = useAgentStore((s) => s.setDirectVideoDuration);
  const setDirectVideoResolution = useAgentStore((s) => s.setDirectVideoResolution);

  const directVideoAvailable = isVideoModelIdAvailable(directVideoModel.id);
  const clampedDirectVideo = directVideoAvailable
    ? clampVideoParamsForModel(directVideoModel, {
        videoAspectRatio: directVideoAspectRatio,
        videoInputMode: directVideoInputMode,
        referenceCount,
        videoDuration: directVideoDuration,
        videoResolution: directVideoResolution,
      })
    : {
        videoAspectRatio: directVideoAspectRatio,
        videoInputMode: directVideoInputMode,
        videoDuration: directVideoDuration,
        videoResolution: directVideoResolution,
      };

  let summary: string;
  if (mediaMode === "video") {
    summary = [
      clampedDirectVideo.videoAspectRatio,
      clampedDirectVideo.videoResolution,
      `${clampedDirectVideo.videoDuration}s`,
    ]
      .filter(Boolean)
      .join(" · ");
  } else if (directImageModel.longImage) {
    const modeLabel = t(
      directLongImageSkill === "webpage"
        ? "settings.longImage.webpage"
        : "settings.longImage.ecommerce",
    );
    const lengthLabel =
      directLongImageSkill === "ecommerce"
        ? ` · ${t(`settings.longImage.lengthOption.${directLongImageLength}`)}`
        : "";
    summary = `${modeLabel}${lengthLabel} · ${directImageSize}`;
  } else if (hasReferenceImages && directImageModel.preservesReferenceDimensions) {
    summary = t("settings.referenceDimensionsSummary");
  } else {
    summary = [
      directImageAspectRatio,
      directImageSize,
      directImageCount > 1 ? `x${directImageCount}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }

  const activeModel = mediaMode === "video" ? directVideoModel : directImageModel;
  const activeModelLabel = modelMenuName(activeModel, t);
  const ActiveModelIcon = getModelIcon(activeModel.id, activeModel.provider).Color;

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      wasModelViewRef.current = false;
      setView("settings");
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex h-8 items-center gap-1.5 rounded-full bg-muted/70 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring data-[state=open]:bg-accent data-[state=open]:text-foreground"
          aria-label={t(
            mediaMode === "video" ? "chat.directVideoSettings" : "chat.directImageSettings",
          )}
        >
          <SlidersIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="max-w-[96px] truncate">{summary}</span>
          {approvedMicroUsd !== undefined && (
            <span className="tabular-nums">{costLabel(approvedMicroUsd)}</span>
          )}
          <CaretDownIcon className="h-3 w-3 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="top"
        sideOffset={8}
        collisionPadding={16}
        style={{ zIndex: 300 }}
        onEscapeKeyDown={(event) => {
          if (view === "model") {
            event.preventDefault();
            setView("settings");
          }
        }}
        className="max-h-[min(70vh,34rem)] w-80 max-w-[calc(100vw-24px)] overflow-y-auto rounded-[18px] border-border/80 bg-popover/95 p-0 shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl"
      >
        {view === "model" ? (
          <>
            <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-border/70 bg-popover/95 px-2.5 py-2 backdrop-blur-xl">
              <button
                type="button"
                onClick={() => setView("settings")}
                aria-label={t("topBar.back")}
                className="flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
              >
                <CaretLeftIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{t("info.model")}</span>
              </button>
            </div>
            <div className="max-h-[min(60vh,26rem)] overflow-y-auto">
              <ModelOptionList
                quoteMicroUsd={quoteMicroUsd}
                hideMediaTabs
                mediaMode={mediaMode}
                currentModel={directImageModel}
                currentVideoModel={directVideoModel}
                onModelChange={(model) => setDirectImageModel(model, projectId)}
                onVideoModelChange={(model) => setDirectVideoModel(model, projectId)}
                onMediaModeChange={() => {}}
                activeOptionRef={activeOptionRef}
                onDismiss={() => setView("settings")}
              />
            </div>
          </>
        ) : (
          <>
            <div className="border-b border-border/70 p-2.5">
              <button
                ref={modelTriggerRef}
                type="button"
                data-direct-model-trigger=""
                aria-label={activeModelLabel}
                title={activeModelLabel}
                onClick={() => setView("model")}
                className="flex h-8 w-full min-w-0 items-center gap-2 overflow-hidden rounded-[9px] bg-muted/65 px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
              >
                <ActiveModelIcon size={14} className="shrink-0" />
                <span className="min-w-0 flex-1 truncate whitespace-nowrap text-left font-medium leading-none text-foreground">
                  {activeModelLabel}
                </span>
                <CaretRightIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              </button>
            </div>
            <SettingsPanel
              embedded
              align="right"
              placement="bottom"
              surface="solid"
              mediaMode={mediaMode}
              imageSettingsProps={{
                currentModel: directImageModel,
                aspectRatio: directImageAspectRatio,
                setAspectRatio: (ratio: AspectRatio) => setDirectImageAspectRatio(ratio, projectId),
                imageSize: directImageSize,
                setImageSize: (size: ImageSize) => setDirectImageSize(size, projectId),
                numberOfImages: directImageCount,
                setNumberOfImages: (count: number) => setDirectImageCount(count, projectId),
                quality: directImageQuality,
                setQuality: (quality: ImageQuality | undefined) =>
                  setDirectImageQuality(quality, projectId),
                background: directImageBackground,
                setBackground: (background: ImageBackground) =>
                  setDirectImageBackground(background, projectId),
                width: directImageWidth,
                height: directImageHeight,
                setDimensions: (width, height) =>
                  setDirectImageDimensions(width, height, projectId),
                setWidth: (width) => setDirectImageDimensions(width, directImageHeight, projectId),
                setHeight: (height) =>
                  setDirectImageDimensions(directImageWidth, height, projectId),
                midjourneyOptions: directMidjourneyOptions,
                setMidjourneyOptions: (options: MidjourneyOptions) =>
                  setDirectMidjourneyOptions(options, projectId),
                hasReferenceImages,
                longImage: directImageModel.longImage
                  ? {
                      skill: directLongImageSkill,
                      setSkill: (skill) => setDirectLongImageSkill(skill, projectId),
                      length: directLongImageLength,
                      setLength: (length) => setDirectLongImageLength(length, projectId),
                      singleRole: directWebpageRole,
                      setSingleRole: (role) => setDirectWebpageRole(role, projectId),
                      referenceCount,
                    }
                  : undefined,
              }}
              videoSettingsProps={{
                currentVideoModel: directVideoModel,
                videoAspectRatio: clampedDirectVideo.videoAspectRatio,
                setVideoAspectRatio: (ratio: VideoAspectRatio) =>
                  setDirectVideoAspectRatio(ratio, projectId),
                videoDuration: clampedDirectVideo.videoDuration,
                setVideoDuration: (duration: number) => setDirectVideoDuration(duration, projectId),
                videoResolution: clampedDirectVideo.videoResolution,
                setVideoResolution: (resolution: VideoResolution) =>
                  setDirectVideoResolution(resolution, projectId),
                videoInputMode:
                  directVideoInputMode === undefined && directVideoModel.id !== "pixverse-v7"
                    ? undefined
                    : clampedDirectVideo.videoInputMode,
                referenceCount,
              }}
            />
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
