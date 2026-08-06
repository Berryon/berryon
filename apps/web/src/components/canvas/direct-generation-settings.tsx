import type { MediaMode } from "@/stores/ai-store-constants";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { CaretDownIcon, CaretUpIcon } from "@phosphor-icons/react";
import type {
  AspectRatio,
  ImageQuality,
  ImageSize,
  MidjourneyOptions,
  VideoAspectRatio,
  VideoResolution,
} from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ModelSelect } from "./model-select";
import { ImageSettings, VideoSettings } from "./settings-panel";

/**
 * Persistent settings block for direct (non-agent) image/video generation.
 * Rendered inline inside the agent composer when the composer mode is
 * generate-image / generate-video. All state lives in useAgentStore and is
 * persisted per project through writeDirectGenerationPreferences.
 */
export function DirectGenerationSettings({
  mediaMode,
  hasReferenceImages = false,
  defaultExpanded = true,
}: {
  mediaMode: MediaMode;
  hasReferenceImages?: boolean;
  defaultExpanded?: boolean;
}) {
  const { t } = useTranslation("canvas");
  const [expanded, setExpanded] = useState(defaultExpanded);
  const projectId = useAIStore((s) => s.projectId);

  const directImageModel = useAgentStore((s) => s.directImageModel);
  const directVideoModel = useAgentStore((s) => s.directVideoModel);
  const directImageAspectRatio = useAgentStore((s) => s.directImageAspectRatio);
  const directImageSize = useAgentStore((s) => s.directImageSize);
  const directImageCount = useAgentStore((s) => s.directImageCount);
  const directImageQuality = useAgentStore((s) => s.directImageQuality);
  const directImageWidth = useAgentStore((s) => s.directImageWidth);
  const directImageHeight = useAgentStore((s) => s.directImageHeight);
  const directMidjourneyOptions = useAgentStore((s) => s.directMidjourneyOptions);
  const directVideoAspectRatio = useAgentStore((s) => s.directVideoAspectRatio);
  const directVideoDuration = useAgentStore((s) => s.directVideoDuration);
  const directVideoResolution = useAgentStore((s) => s.directVideoResolution);

  const setDirectImageModel = useAgentStore((s) => s.setDirectImageModel);
  const setDirectVideoModel = useAgentStore((s) => s.setDirectVideoModel);
  const setDirectImageAspectRatio = useAgentStore((s) => s.setDirectImageAspectRatio);
  const setDirectImageSize = useAgentStore((s) => s.setDirectImageSize);
  const setDirectImageCount = useAgentStore((s) => s.setDirectImageCount);
  const setDirectImageQuality = useAgentStore((s) => s.setDirectImageQuality);
  const setDirectImageDimensions = useAgentStore((s) => s.setDirectImageDimensions);
  const setDirectMidjourneyOptions = useAgentStore((s) => s.setDirectMidjourneyOptions);
  const setDirectVideoAspectRatio = useAgentStore((s) => s.setDirectVideoAspectRatio);
  const setDirectVideoDuration = useAgentStore((s) => s.setDirectVideoDuration);
  const setDirectVideoResolution = useAgentStore((s) => s.setDirectVideoResolution);

  return (
    <div className="border-t border-border/80 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground/80 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {expanded ? (
            <CaretUpIcon className="h-3 w-3 shrink-0" />
          ) : (
            <CaretDownIcon className="h-3 w-3 shrink-0" />
          )}
          {t(mediaMode === "video" ? "chat.directVideoSettings" : "chat.directImageSettings")}
        </button>
        <ModelSelect
          placement="bottom"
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
      {expanded ? (
        mediaMode === "video" ? (
          <VideoSettings
            currentVideoModel={directVideoModel}
            videoAspectRatio={directVideoAspectRatio}
            setVideoAspectRatio={(ratio: VideoAspectRatio) =>
              setDirectVideoAspectRatio(ratio, projectId)
            }
            videoDuration={directVideoDuration}
            setVideoDuration={(duration: number) => setDirectVideoDuration(duration, projectId)}
            videoResolution={directVideoResolution}
            setVideoResolution={(resolution: VideoResolution) =>
              setDirectVideoResolution(resolution, projectId)
            }
          />
        ) : (
          <ImageSettings
            currentModel={directImageModel}
            aspectRatio={directImageAspectRatio}
            setAspectRatio={(ratio: AspectRatio) => setDirectImageAspectRatio(ratio, projectId)}
            imageSize={directImageSize}
            setImageSize={(size: ImageSize) => setDirectImageSize(size, projectId)}
            numberOfImages={directImageCount}
            setNumberOfImages={(count: number) => setDirectImageCount(count, projectId)}
            quality={directImageQuality}
            setQuality={(quality: ImageQuality | undefined) =>
              setDirectImageQuality(quality, projectId)
            }
            width={directImageWidth}
            height={directImageHeight}
            setDimensions={(width, height) => setDirectImageDimensions(width, height, projectId)}
            setWidth={(width) => setDirectImageDimensions(width, directImageHeight, projectId)}
            setHeight={(height) => setDirectImageDimensions(directImageWidth, height, projectId)}
            midjourneyOptions={directMidjourneyOptions}
            setMidjourneyOptions={(options: MidjourneyOptions) =>
              setDirectMidjourneyOptions(options, projectId)
            }
            hasReferenceImages={hasReferenceImages}
          />
        )
      ) : null}
    </div>
  );
}
