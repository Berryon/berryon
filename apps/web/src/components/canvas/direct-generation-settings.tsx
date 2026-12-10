import { CaretDownIcon, SlidersIcon } from "@phosphor-icons/react";
import type {
  AspectRatio,
  ImageBackground,
  ImageQuality,
  ImageSize,
  MidjourneyOptions,
  VideoAspectRatio,
  VideoResolution,
} from "@repo/shared";
import { quoteImageMicroUsd } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCostLabel } from "@/lib/billing-display";
import type { MediaMode } from "@/stores/ai-store-constants";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { ModelSelect } from "./model-select";
import { SettingsPanel } from "./settings-panel";

/**
 * Direct (non-agent) image/video generation settings.
 *
 * Rendered as a compact control-row trigger (like the canvas action bar
 * settings button) so it never expands the composer height. The popover
 * reuses SettingsPanel from the canvas; all state lives in useAgentStore
 * and is persisted per project through writeDirectGenerationPreferences.
 */
export function DirectGenerationSettings({
  mediaMode,
  hasReferenceImages = false,
  referenceCount = 0,
}: {
  mediaMode: MediaMode;
  hasReferenceImages?: boolean;
  referenceCount?: number;
}) {
  const { t } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const projectId = useAIStore((s) => s.projectId);

  const directImageModel = useAgentStore((s) => s.directImageModel);
  const directVideoModel = useAgentStore((s) => s.directVideoModel);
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

  let summary: string;
  if (mediaMode === "video") {
    summary = [directVideoAspectRatio, directVideoResolution, `${directVideoDuration}s`]
      .filter(Boolean)
      .join(" · ");
  } else if (directImageModel.longImage) {
    const microUsd = quoteImageMicroUsd({
      modelId: directImageModel.id,
      imageSize: directImageSize,
      numberOfImages: 1,
      referenceImageCount: referenceCount,
      longImage: {
        skill: directLongImageSkill,
        ...(directLongImageSkill === "ecommerce" ? { length: directLongImageLength } : {}),
      },
    }).microUsd;
    const modeLabel = t(
      directLongImageSkill === "webpage"
        ? "settings.longImage.webpage"
        : "settings.longImage.ecommerce",
    );
    const lengthLabel =
      directLongImageSkill === "ecommerce"
        ? ` · ${t(`settings.longImage.lengthOption.${directLongImageLength}`)}`
        : "";
    summary = `${modeLabel}${lengthLabel} · ${directImageSize} · ${costLabel(microUsd)}`;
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

  return (
    <Popover>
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
          <CaretDownIcon className="h-3 w-3 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="top"
        sideOffset={8}
        collisionPadding={16}
        className="z-250 max-h-[min(70vh,34rem)] w-72 overflow-y-auto rounded-[18px] border-border/80 bg-popover/95 p-0 shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl"
      >
        <div className="border-b border-border/70 p-2.5">
          <ModelSelect
            className="w-full"
            placement="top"
            surface="solid"
            hideMediaTabs
            mediaMode={mediaMode}
            currentModel={directImageModel}
            currentVideoModel={directVideoModel}
            onModelChange={(model) => setDirectImageModel(model, projectId)}
            onVideoModelChange={(model) => setDirectVideoModel(model, projectId)}
            onMediaModeChange={() => {}}
          />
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
            setDimensions: (width, height) => setDirectImageDimensions(width, height, projectId),
            setWidth: (width) => setDirectImageDimensions(width, directImageHeight, projectId),
            setHeight: (height) => setDirectImageDimensions(directImageWidth, height, projectId),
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
            videoAspectRatio: directVideoAspectRatio,
            setVideoAspectRatio: (ratio: VideoAspectRatio) =>
              setDirectVideoAspectRatio(ratio, projectId),
            videoDuration: directVideoDuration,
            setVideoDuration: (duration: number) => setDirectVideoDuration(duration, projectId),
            videoResolution: directVideoResolution,
            setVideoResolution: (resolution: VideoResolution) =>
              setDirectVideoResolution(resolution, projectId),
            videoInputMode: directVideoInputMode,
            referenceCount,
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
