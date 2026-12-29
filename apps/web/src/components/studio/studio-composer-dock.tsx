import {
  ArrowClockwise,
  ArrowsLeftRight,
  FilmSlate,
  MusicNotes,
  Plus,
  SpeakerHigh,
  SpeakerSlash,
  SpinnerGap,
  Stack,
} from "@phosphor-icons/react";
import {
  type AspectRatio,
  type ImageBackground,
  type ImageQuality,
  type ImageSize,
  type MidjourneyOptions,
  MUSE_VIDEO_2_MODEL_ID,
  NANO_BANANA_3_MODEL_ID,
  type QuoteRuntimeOptions,
  type VideoAspectRatio,
  type VideoResolution,
} from "@repo/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { openApiKeySettings } from "@/lib/api-keys";
import { isComposingKey } from "@/lib/ime-keyboard";
import { cn } from "@/lib/utils";
import { formatQuoteUsd } from "@/site/lib/format-usd";
import { type StudioGeneratedImageItem, StudioSlotSourcePopover } from "./studio-image-picker";
import { StudioAddMediaTile, StudioMediaTile } from "./studio-media-slot";
import { StudioModeSwitch } from "./studio-mode-switch";
import {
  formatStudioUsd,
  quoteStudioImageMicroUsd,
  quoteStudioVideoMicroUsd,
  resolveMaxImageCount,
  resolveStudioImageMaxReferenceImages,
  resolveStudioVideoRatios,
  STUDIO_QUALITY_LABELS,
  type StudioComposerMode,
  type StudioImageModelSpec,
  type StudioLocale,
  type StudioLongImageState,
  type StudioMediaKind,
  type StudioRequoteState,
  type StudioVideoComposerMode,
  type StudioVideoModelSpec,
  usesFrameDrivenVideoAspectRatio,
} from "./studio-models";
import {
  STUDIO_PILL_CLASS,
  StudioAdvancedPopover,
  StudioAspectRatioPopover,
  StudioDurationPopover,
  StudioModelPopover,
  type StudioSelectOption,
  StudioSelectPopover,
} from "./studio-popovers";
import { formatClipDurationBadge, type LocalImageMetadata } from "./studio-upload-helper";

export interface StudioReferenceItem {
  id: string;
  previewUrl: string;
  uploadedUrl?: string;
  uploading: boolean;
  probing?: boolean;
  failed?: boolean;
  errorMessage?: string;
  meta?: LocalImageMetadata;
}

export interface StudioReferenceMediaItem {
  id: string;
  previewName: string;
  uploadedUrl?: string;
  durationSeconds: number;
  uploading: boolean;
  probing?: boolean;
  failed?: boolean;
  errorMessage?: string;
}

interface StudioComposerDockProps {
  locale: StudioLocale;
  kind: StudioMediaKind;
  modes: readonly StudioComposerMode[];
  onModeChange: (mode: StudioComposerMode) => void;
  keyNotice: string | null;
  lockedModels?: ReadonlyMap<string, string>;
  prompt: string;
  onPromptChange: (value: string) => void;
  videoModels: readonly StudioVideoModelSpec[];
  imageModels: readonly StudioImageModelSpec[];
  videoModel: StudioVideoModelSpec;
  onSelectVideoModel: (modelId: string) => void;
  imageModel: StudioImageModelSpec;
  onSelectImageModel: (modelId: string) => void;
  videoComposerMode: StudioVideoComposerMode;
  onVideoComposerModeChange: (mode: StudioVideoComposerMode) => void;
  videoAspectRatio: VideoAspectRatio;
  onVideoAspectRatioChange: (ratio: VideoAspectRatio) => void;
  videoDuration: number;
  onVideoDurationChange: (duration: number) => void;
  videoResolution?: VideoResolution;
  onVideoResolutionChange: (resolution: VideoResolution) => void;
  videoAudio: boolean;
  onVideoAudioChange: (audio: boolean) => void;
  startFrame: StudioReferenceItem | null;
  endFrame: StudioReferenceItem | null;
  onPickStartFrame: (file: File) => void;
  onRemoveStartFrame: () => void;
  onRetryStartFrame: () => void;
  onPickEndFrame: (file: File) => void;
  onRemoveEndFrame: () => void;
  onRetryEndFrame: () => void;
  onSwapFrames: () => void;
  imageAspectRatio: AspectRatio;
  onImageAspectRatioChange: (ratio: AspectRatio) => void;
  imageSize: ImageSize;
  onImageSizeChange: (size: ImageSize) => void;
  imageQuality: ImageQuality;
  onImageQualityChange: (quality: ImageQuality) => void;
  imageCount: number;
  onImageCountChange: (count: number) => void;
  imageBackground: ImageBackground;
  onImageBackgroundChange: (background: ImageBackground) => void;
  imageWidth?: number;
  imageHeight?: number;
  onImageDimensionsChange: (width: number | undefined, height: number | undefined) => void;
  midjourneyOptions: MidjourneyOptions;
  onMidjourneyOptionsChange: (options: MidjourneyOptions) => void;
  longImageOptions: StudioLongImageState;
  onLongImageOptionsChange: (options: StudioLongImageState) => void;
  referenceImages: readonly StudioReferenceItem[];
  onPickReferenceImage: (files: File[]) => void;
  onRemoveReferenceImage: (id: string) => void;
  onRetryReferenceImage: (id: string) => void;
  referenceVideos: readonly StudioReferenceMediaItem[];
  onPickReferenceVideos: (files: File[]) => void;
  onRemoveReferenceVideo: (id: string) => void;
  onRetryReferenceVideo: (id: string) => void;
  referenceAudios: readonly StudioReferenceMediaItem[];
  onPickReferenceAudios: (files: File[]) => void;
  onRemoveReferenceAudio: (id: string) => void;
  onRetryReferenceAudio: (id: string) => void;
  historyImages: readonly StudioGeneratedImageItem[];
  hasMoreHistory: boolean;
  loadingMoreHistory: boolean;
  onLoadMoreHistory: () => void;
  onPickHistoryReferenceImages: (items: StudioGeneratedImageItem[]) => void;
  onPickHistoryStartFrame: (item: StudioGeneratedImageItem) => void;
  onPickHistoryEndFrame: (item: StudioGeneratedImageItem) => void;
  videoReferenceCountForQuote: number;
  referenceVideoSecondsForQuote?: readonly number[];
  quoteMicroUsd: number | null;
  requote: StudioRequoteState | null;
  quoteRuntime?: QuoteRuntimeOptions;
  blockingMessage: string | null;
  showBlockingHint: boolean;
  promptMaxChars: number;
  measuredPromptLength: number;
  isUploading: boolean;
  billingEnabled: boolean;
  onRefreshPrice: () => void;
  submitting: boolean;
  isAuthenticated: boolean;
  onSubmit: () => void;
}

const VIDEO_RESOLUTION_META: Record<
  VideoResolution,
  { label: string; descEn: string; descZh: string }
> = {
  "480p": { label: "480p", descEn: "Preview SD · concept check", descZh: "预览画质 · 适合试创意" },
  "720p": { label: "720p", descEn: "Standard HD", descZh: "高清标准 · 均衡流畅" },
  "768p": { label: "768p", descEn: "Sharp HD", descZh: "清晰高清 · 画面细腻" },
  "1080p": { label: "1080p", descEn: "Full HD commercial", descZh: "全高清 · 商业成片标准" },
  "2k": { label: "2K", descEn: "Ultra sharp 2K", descZh: "2K 超清画质" },
  "4k": { label: "4K", descEn: "Flagship 4K cinema", descZh: "4K 旗舰级超清" },
};

const IMAGE_SIZE_DESC: Record<ImageSize, { en: string; "zh-CN": string }> = {
  "0.5K": { en: "Quick sketch", "zh-CN": "极速草图" },
  "1K": { en: "Standard crisp", "zh-CN": "标准清晰" },
  "2K": { en: "Commercial HD", "zh-CN": "商业高清" },
  "3K": { en: "Ultra detail", "zh-CN": "3K 细腻画质" },
  "4K": { en: "Print-ready 4K", "zh-CN": "4K 印刷级超清" },
  "8K": { en: "Master 8K (1 image)", "zh-CN": "8K 极致超清（限单张）" },
};

function FrameSlotTile({
  item,
  label,
  emptyTitle,
  testId,
  isZh,
  onPick,
  onRemove,
  onRetry,
  removeAriaLabel,
  locale,
  isAuthenticated,
  historyImages,
  hasMoreHistory,
  loadingMoreHistory,
  onLoadMoreHistory,
  onPickHistoryImage,
}: {
  item: StudioReferenceItem | null;
  label: string;
  emptyTitle: string;
  testId: string;
  isZh: boolean;
  onPick: () => void;
  onRemove: () => void;
  onRetry: () => void;
  removeAriaLabel: string;
  locale: StudioLocale;
  isAuthenticated: boolean;
  historyImages: readonly StudioGeneratedImageItem[];
  hasMoreHistory: boolean;
  loadingMoreHistory: boolean;
  onLoadMoreHistory: () => void;
  onPickHistoryImage: (item: StudioGeneratedImageItem) => void;
}) {
  if (item) {
    return (
      <StudioMediaTile
        data-studio-frame-filled={testId}
        previewUrl={item.previewUrl}
        label={label}
        uploading={item.uploading}
        failed={item.failed}
        errorMessage={item.errorMessage}
        isZh={isZh}
        removeLabel={removeAriaLabel}
        onRemove={onRemove}
        onRetry={onRetry}
      />
    );
  }

  return (
    <StudioSlotSourcePopover
      locale={locale}
      isAuthenticated={isAuthenticated}
      historyImages={historyImages}
      hasMoreHistory={hasMoreHistory}
      loadingMoreHistory={loadingMoreHistory}
      onLoadMoreHistory={onLoadMoreHistory}
      maxPickCount={1}
      title={emptyTitle}
      onRequestLocalUpload={onPick}
      onPickHistoryImages={(picked) => {
        const first = picked[0];
        if (first) onPickHistoryImage(first);
      }}
    >
      <StudioAddMediaTile
        data-studio-frame-slot={testId}
        title={emptyTitle}
        icon={<Plus className="size-4" />}
        label={label}
      />
    </StudioSlotSourcePopover>
  );
}

export function StudioComposerDock({
  locale,
  kind,
  modes,
  onModeChange,
  keyNotice,
  lockedModels,
  prompt,
  onPromptChange,
  videoModels,
  imageModels,
  videoModel,
  onSelectVideoModel,
  imageModel,
  onSelectImageModel,
  videoComposerMode,
  onVideoComposerModeChange,
  videoAspectRatio,
  onVideoAspectRatioChange,
  videoDuration,
  onVideoDurationChange,
  videoResolution,
  onVideoResolutionChange,
  videoAudio,
  onVideoAudioChange,
  startFrame,
  endFrame,
  onPickStartFrame,
  onRemoveStartFrame,
  onRetryStartFrame,
  onPickEndFrame,
  onRemoveEndFrame,
  onRetryEndFrame,
  onSwapFrames,
  imageAspectRatio,
  onImageAspectRatioChange,
  imageSize,
  onImageSizeChange,
  imageQuality,
  onImageQualityChange,
  imageCount,
  onImageCountChange,
  imageBackground,
  onImageBackgroundChange,
  imageWidth,
  imageHeight,
  onImageDimensionsChange,
  midjourneyOptions,
  onMidjourneyOptionsChange,
  longImageOptions,
  onLongImageOptionsChange,
  referenceImages,
  onPickReferenceImage,
  onRemoveReferenceImage,
  onRetryReferenceImage,
  referenceVideos,
  onPickReferenceVideos,
  onRemoveReferenceVideo,
  onRetryReferenceVideo,
  referenceAudios,
  onPickReferenceAudios,
  onRemoveReferenceAudio,
  onRetryReferenceAudio,
  historyImages,
  hasMoreHistory,
  loadingMoreHistory,
  onLoadMoreHistory,
  onPickHistoryReferenceImages,
  onPickHistoryStartFrame,
  onPickHistoryEndFrame,
  videoReferenceCountForQuote,
  referenceVideoSecondsForQuote,
  quoteMicroUsd,
  requote,
  quoteRuntime,
  blockingMessage,
  showBlockingHint,
  promptMaxChars,
  measuredPromptLength,
  isUploading,
  billingEnabled,
  onRefreshPrice,
  submitting,
  isAuthenticated,
  onSubmit,
}: StudioComposerDockProps) {
  const isZh = locale === "zh-CN";
  const dockRef = useRef<HTMLDivElement>(null);
  const [engaged, setEngaged] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const startFrameInputRef = useRef<HTMLInputElement>(null);
  const endFrameInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  const isFramesUi =
    kind === "video" && videoComposerMode === "frames" && videoModel.supportsFramesMode;
  const isVideoRefUi =
    kind === "video" && videoComposerMode === "reference" && videoModel.supportsReferenceMode;
  const maxRefImages =
    kind === "video"
      ? videoModel.maxReferenceImages
      : resolveStudioImageMaxReferenceImages(imageModel, longImageOptions.skill);
  const canAddRefImages =
    (kind === "image" || isVideoRefUi) && maxRefImages > 0 && referenceImages.length < maxRefImages;
  const canAddRefVideos =
    isVideoRefUi &&
    videoModel.maxReferenceVideos > 0 &&
    referenceVideos.length < videoModel.maxReferenceVideos;
  const canAddRefAudios =
    isVideoRefUi &&
    videoModel.maxReferenceAudios > 0 &&
    referenceAudios.length < videoModel.maxReferenceAudios;

  const hasFrames = Boolean(
    startFrame?.uploadedUrl || (videoModel.supportsStartEndFrames && endFrame?.uploadedUrl),
  );
  const hasReferenceImages = referenceImages.some((item) => item.uploadedUrl);
  const availableVideoRatios = useMemo(
    () => resolveStudioVideoRatios(videoModel, videoComposerMode, hasFrames, hasReferenceImages),
    [videoModel, videoComposerMode, hasFrames, hasReferenceImages],
  );
  const frameDrivenRatio =
    kind === "video" &&
    usesFrameDrivenVideoAspectRatio(videoModel, videoComposerMode, Boolean(startFrame));

  const totalVideoSeconds = useMemo(
    () => referenceVideos.reduce((acc, item) => acc + item.durationSeconds, 0),
    [referenceVideos],
  );
  const totalAudioSeconds = useMemo(
    () => referenceAudios.reduce((acc, item) => acc + item.durationSeconds, 0),
    [referenceAudios],
  );

  const videoResolutionOptions = useMemo<StudioSelectOption<VideoResolution>[]>(
    () =>
      videoModel.resolutions.map((res) => {
        const meta = VIDEO_RESOLUTION_META[res];
        return {
          value: res,
          label: meta?.label ?? res,
          description: meta ? (isZh ? meta.descZh : meta.descEn) : undefined,
          priceMicroUsd: quoteStudioVideoMicroUsd(
            {
              modelId: videoModel.id,
              duration: videoDuration,
              resolution: res,
              referenceImageCount: videoReferenceCountForQuote,
              referenceVideoSeconds: referenceVideoSecondsForQuote,
            },
            quoteRuntime,
          ),
        };
      }),
    [
      videoModel.id,
      videoModel.resolutions,
      videoDuration,
      videoReferenceCountForQuote,
      referenceVideoSecondsForQuote,
      quoteRuntime,
      isZh,
    ],
  );

  const imageSizeOptions = useMemo<StudioSelectOption<ImageSize>[]>(
    () =>
      imageModel.sizes.map((size) => {
        const maxForSize = resolveMaxImageCount(imageModel, size);
        const effectiveCount = Math.min(imageCount, maxForSize);
        const refCount = Math.min(
          referenceImages.filter((r) => Boolean(r.uploadedUrl)).length,
          resolveStudioImageMaxReferenceImages(imageModel, longImageOptions.skill),
        );
        return {
          value: size,
          label: size,
          description: IMAGE_SIZE_DESC[size]?.[locale],
          priceMicroUsd: quoteStudioImageMicroUsd(
            {
              modelId: imageModel.id,
              aspectRatio: imageAspectRatio,
              imageSize: size,
              quality: imageQuality,
              numberOfImages: effectiveCount,
              referenceImageCount: refCount,
              width: imageWidth,
              height: imageHeight,
              longImage: imageModel.longImage ? longImageOptions : undefined,
            },
            quoteRuntime,
          ),
        };
      }),
    [
      imageModel,
      imageCount,
      imageAspectRatio,
      imageQuality,
      referenceImages,
      imageWidth,
      imageHeight,
      longImageOptions,
      quoteRuntime,
      locale,
    ],
  );

  const imageQualityOptions = useMemo<StudioSelectOption<ImageQuality>[]>(
    () =>
      imageModel.qualities.map((quality) => ({
        value: quality,
        label: STUDIO_QUALITY_LABELS[quality][locale],
        description: isZh
          ? STUDIO_QUALITY_LABELS[quality].descZh
          : STUDIO_QUALITY_LABELS[quality].descEn,
        priceMicroUsd: quoteStudioImageMicroUsd(
          {
            modelId: imageModel.id,
            aspectRatio: imageAspectRatio,
            imageSize,
            quality,
            numberOfImages: imageCount,
            referenceImageCount: Math.min(
              referenceImages.filter((r) => Boolean(r.uploadedUrl)).length,
              resolveStudioImageMaxReferenceImages(imageModel, longImageOptions.skill),
            ),
            width: imageWidth,
            height: imageHeight,
          },
          quoteRuntime,
        ),
      })),
    [
      imageModel,
      imageAspectRatio,
      imageSize,
      imageCount,
      referenceImages,
      longImageOptions.skill,
      imageWidth,
      imageHeight,
      quoteRuntime,
      locale,
      isZh,
    ],
  );

  const maxImageCount = resolveMaxImageCount(imageModel, imageSize);
  const imageCountOptions = useMemo<StudioSelectOption<number>[]>(() => {
    if (!imageModel.supportsN || imageModel.fixedOutputCount || maxImageCount <= 1) return [];
    return Array.from({ length: maxImageCount }, (_, idx) => {
      const count = idx + 1;
      return {
        value: count,
        label: isZh ? `${count} 张` : `${count} ${count === 1 ? "image" : "images"}`,
        priceMicroUsd: quoteStudioImageMicroUsd(
          {
            modelId: imageModel.id,
            aspectRatio: imageAspectRatio,
            imageSize,
            quality: imageQuality,
            numberOfImages: count,
            referenceImageCount: Math.min(
              referenceImages.filter((r) => Boolean(r.uploadedUrl)).length,
              resolveStudioImageMaxReferenceImages(imageModel, longImageOptions.skill),
            ),
            width: imageWidth,
            height: imageHeight,
          },
          quoteRuntime,
        ),
      };
    });
  }, [
    imageModel,
    maxImageCount,
    imageAspectRatio,
    imageSize,
    imageQuality,
    referenceImages,
    longImageOptions.skill,
    imageWidth,
    imageHeight,
    quoteRuntime,
    isZh,
  ]);

  const preservesRefDims =
    kind === "image" && imageModel.preservesReferenceDimensions && referenceImages.length > 0;
  const showImageResolution =
    kind === "image" &&
    !imageModel.longImage &&
    !imageModel.supportsCustomDimensions &&
    !imageModel.supportsHd &&
    !preservesRefDims &&
    imageModel.sizes.length > 1;

  const totalAttachmentCount = isFramesUi
    ? Number(Boolean(startFrame)) + Number(Boolean(endFrame))
    : referenceImages.length + (isVideoRefUi ? referenceVideos.length + referenceAudios.length : 0);
  const useDesktopTopAttachmentRow = totalAttachmentCount >= 2;

  const displayedMicroUsd = requote ? requote.microUsd : quoteMicroUsd;
  const formattedPrice =
    displayedMicroUsd !== null && displayedMicroUsd > 0
      ? formatQuoteUsd(displayedMicroUsd)
      : requote
        ? formatQuoteUsd(requote.microUsd)
        : formatStudioUsd(displayedMicroUsd);
  const exactPriceTitle =
    displayedMicroUsd !== null && displayedMicroUsd > 0
      ? formatQuoteUsd(displayedMicroUsd)
      : undefined;
  const showPromptCounter = measuredPromptLength > promptMaxChars * 0.8;
  const promptTooLong = measuredPromptLength > promptMaxChars;
  const submitDisabled = submitting || isUploading || Boolean(blockingMessage);

  const renderMediaSlots = () => {
    if (isFramesUi) {
      return (
        <div className="flex flex-wrap items-center gap-1.5">
          <FrameSlotTile
            item={startFrame}
            label={isZh ? "首帧" : "Start"}
            emptyTitle={isZh ? "选择首帧图片" : "Choose start frame"}
            testId="start"
            isZh={isZh}
            locale={locale}
            isAuthenticated={isAuthenticated}
            historyImages={historyImages}
            hasMoreHistory={hasMoreHistory}
            loadingMoreHistory={loadingMoreHistory}
            onLoadMoreHistory={onLoadMoreHistory}
            onPickHistoryImage={onPickHistoryStartFrame}
            onPick={() => startFrameInputRef.current?.click()}
            onRemove={onRemoveStartFrame}
            onRetry={onRetryStartFrame}
            removeAriaLabel={isZh ? "移除首帧" : "Remove start frame"}
          />
          {videoModel.supportsStartEndFrames ? (
            <>
              {startFrame &&
              endFrame &&
              !startFrame.uploading &&
              !endFrame.uploading &&
              !startFrame.failed &&
              !endFrame.failed ? (
                <button
                  type="button"
                  onClick={onSwapFrames}
                  data-studio-swap-frames
                  aria-label={isZh ? "互换首尾帧" : "Swap start and end frames"}
                  title={isZh ? "互换首尾帧" : "Swap start and end frames"}
                  className="flex size-6 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/14 hover:text-foreground"
                >
                  <ArrowsLeftRight className="size-3" />
                </button>
              ) : null}
              <FrameSlotTile
                item={endFrame}
                label={isZh ? "尾帧" : "End"}
                emptyTitle={isZh ? "选择尾帧图片（可选）" : "Choose end frame (optional)"}
                testId="end"
                isZh={isZh}
                locale={locale}
                isAuthenticated={isAuthenticated}
                historyImages={historyImages}
                hasMoreHistory={hasMoreHistory}
                loadingMoreHistory={loadingMoreHistory}
                onLoadMoreHistory={onLoadMoreHistory}
                onPickHistoryImage={onPickHistoryEndFrame}
                onPick={() => endFrameInputRef.current?.click()}
                onRemove={onRemoveEndFrame}
                onRetry={onRetryEndFrame}
                removeAriaLabel={isZh ? "移除尾帧" : "Remove end frame"}
              />
            </>
          ) : null}
        </div>
      );
    }

    if (kind === "video" && !isVideoRefUi) {
      return null;
    }

    return (
      <div className="flex max-w-full flex-wrap items-center gap-1.5">
        {referenceImages.map((ref, index) => {
          const label = isZh ? `图 ${index + 1}` : `Img ${index + 1}`;
          return (
            <StudioMediaTile
              key={ref.id}
              data-studio-ref-label={label}
              previewUrl={ref.previewUrl}
              label={label}
              uploading={ref.uploading}
              failed={ref.failed}
              errorMessage={ref.errorMessage}
              isZh={isZh}
              removeLabel={isZh ? "移除参考图" : "Remove reference"}
              onRemove={() => onRemoveReferenceImage(ref.id)}
              onRetry={() => onRetryReferenceImage(ref.id)}
            />
          );
        })}

        {canAddRefImages ? (
          <StudioSlotSourcePopover
            locale={locale}
            isAuthenticated={isAuthenticated}
            historyImages={historyImages}
            hasMoreHistory={hasMoreHistory}
            loadingMoreHistory={loadingMoreHistory}
            onLoadMoreHistory={onLoadMoreHistory}
            maxPickCount={Math.max(1, maxRefImages - referenceImages.length)}
            requireKlingLongImageCompatible={kind === "image" && imageModel.longImage}
            title={
              isZh
                ? `添加参考图（${referenceImages.length}/${maxRefImages}）`
                : `Add reference image (${referenceImages.length}/${maxRefImages})`
            }
            onRequestLocalUpload={() => imageInputRef.current?.click()}
            onPickHistoryImages={onPickHistoryReferenceImages}
          >
            <StudioAddMediaTile
              data-studio-add-ref
              title={
                isZh
                  ? `添加参考图（${referenceImages.length}/${maxRefImages}）`
                  : `Add reference image (${referenceImages.length}/${maxRefImages})`
              }
              icon={<Plus className="size-4" />}
              label={
                referenceImages.length > 0
                  ? `${referenceImages.length}/${maxRefImages}`
                  : isZh
                    ? "参考图"
                    : "Image"
              }
            />
          </StudioSlotSourcePopover>
        ) : null}

        {isVideoRefUi
          ? referenceVideos.map((clip, index) => (
              <StudioMediaTile
                key={clip.id}
                icon={<FilmSlate className="size-4" />}
                label={`${index + 1} · ${clip.probing ? "…" : formatClipDurationBadge(clip.durationSeconds)}`}
                title={clip.previewName}
                uploading={clip.uploading}
                failed={clip.failed}
                errorMessage={clip.errorMessage}
                isZh={isZh}
                removeLabel={
                  isZh
                    ? `移除参考视频 ${index + 1}：${clip.previewName}`
                    : `Remove reference video ${index + 1}: ${clip.previewName}`
                }
                onRemove={() => onRemoveReferenceVideo(clip.id)}
                onRetry={() => onRetryReferenceVideo(clip.id)}
              />
            ))
          : null}

        {canAddRefVideos ? (
          <StudioAddMediaTile
            data-studio-add-ref-video
            onClick={() => videoInputRef.current?.click()}
            title={
              isZh
                ? `上传参考视频（${referenceVideos.length}/${videoModel.maxReferenceVideos}，≤${videoModel.maxReferenceTotalSeconds}s）`
                : `Upload reference video (${referenceVideos.length}/${videoModel.maxReferenceVideos})`
            }
            icon={<FilmSlate className="size-4" />}
            label={isZh ? "视频" : "Clip"}
          />
        ) : null}

        {isVideoRefUi
          ? referenceAudios.map((clip, index) => (
              <StudioMediaTile
                key={clip.id}
                icon={<MusicNotes className="size-4" />}
                label={`${index + 1} · ${clip.probing ? "…" : formatClipDurationBadge(clip.durationSeconds)}`}
                title={clip.previewName}
                uploading={clip.uploading}
                failed={clip.failed}
                errorMessage={clip.errorMessage}
                isZh={isZh}
                removeLabel={
                  isZh
                    ? `移除参考音频 ${index + 1}：${clip.previewName}`
                    : `Remove reference audio ${index + 1}: ${clip.previewName}`
                }
                onRemove={() => onRemoveReferenceAudio(clip.id)}
                onRetry={() => onRetryReferenceAudio(clip.id)}
              />
            ))
          : null}

        {canAddRefAudios ? (
          <StudioAddMediaTile
            data-studio-add-ref-audio
            onClick={() => audioInputRef.current?.click()}
            title={
              isZh
                ? `上传参考音频（${referenceAudios.length}/${videoModel.maxReferenceAudios}）`
                : `Upload reference audio (${referenceAudios.length}/${videoModel.maxReferenceAudios})`
            }
            icon={<MusicNotes className="size-4" />}
            label={isZh ? "音频" : "Audio"}
          />
        ) : null}

        {isVideoRefUi && totalVideoSeconds > 0 ? (
          <span
            data-studio-video-seconds-meter
            className="px-1 text-xs text-muted-foreground tabular-nums"
          >
            {isZh ? "视频" : "Vid"} {formatClipDurationBadge(totalVideoSeconds)} /{" "}
            {videoModel.maxReferenceTotalSeconds}s
          </span>
        ) : null}

        {isVideoRefUi && totalAudioSeconds > 0 ? (
          <span
            data-studio-audio-seconds-meter
            className="px-1 text-xs text-muted-foreground tabular-nums"
          >
            {isZh ? "音频" : "Aud"} {formatClipDurationBadge(totalAudioSeconds)}
            {videoModel.id === MUSE_VIDEO_2_MODEL_ID
              ? ""
              : ` / ${videoModel.maxReferenceTotalSeconds}s`}
          </span>
        ) : null}
      </div>
    );
  };

  const mediaSlots = renderMediaSlots();
  const hasDraft = prompt.trim().length > 0 || totalAttachmentCount > 0;
  const collapsedOnPhone = !hasDraft && !engaged;

  useEffect(() => {
    if (!engaged) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (
        dockRef.current?.contains(target) ||
        target?.closest("[data-radix-popper-content-wrapper], [role=dialog]")
      ) {
        return;
      }
      setEngaged(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [engaged]);

  return (
    <div className="pointer-events-none sticky bottom-3 z-30 mx-auto w-full max-w-4xl px-2 sm:bottom-5 sm:px-0">
      <div
        ref={dockRef}
        data-studio-composer-dock
        className="studio-dock pointer-events-auto relative rounded-2xl border p-3 sm:p-3.5"
      >
        <input
          ref={imageInputRef}
          type="file"
          accept={
            kind === "image" && imageModel.longImage
              ? "image/png,image/jpeg"
              : "image/png,image/jpeg,image/webp"
          }
          multiple={maxRefImages > 1}
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            if (files.length > 0) onPickReferenceImage(files);
          }}
        />
        <input
          ref={startFrameInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) onPickStartFrame(file);
          }}
        />
        <input
          ref={endFrameInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) onPickEndFrame(file);
          }}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm"
          multiple={videoModel.maxReferenceVideos > 1}
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            if (files.length > 0) onPickReferenceVideos(files);
          }}
        />
        <input
          ref={audioInputRef}
          type="file"
          accept="audio/mpeg,audio/mp4,audio/wav,audio/ogg"
          multiple={videoModel.maxReferenceAudios > 1}
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            if (files.length > 0) onPickReferenceAudios(files);
          }}
        />

        <div
          className={cn(
            "flex flex-col gap-2.5",
            !useDesktopTopAttachmentRow && "sm:flex-row sm:items-start sm:gap-3",
          )}
        >
          {mediaSlots ? (
            <div
              className={cn(
                "min-w-0",
                useDesktopTopAttachmentRow ? "pb-1" : "sm:shrink-0",
                collapsedOnPhone && "max-sm:hidden",
              )}
            >
              {mediaSlots}
            </div>
          ) : null}

          <div className="relative flex min-w-0 flex-1 flex-col">
            <textarea
              value={prompt}
              onChange={(event) => onPromptChange(event.target.value)}
              onKeyDown={(event) => {
                if (
                  !isComposingKey(event.nativeEvent) &&
                  (event.metaKey || event.ctrlKey) &&
                  event.key === "Enter"
                ) {
                  event.preventDefault();
                  if (!submitDisabled && !keyNotice) onSubmit();
                }
              }}
              rows={1}
              data-studio-prompt-input
              aria-label={isZh ? "提示词" : "Prompt"}
              onFocus={() => setEngaged(true)}
              placeholder={
                kind === "video"
                  ? isFramesUi
                    ? videoModel.supportsStartEndFrames
                      ? isZh
                        ? "描述两张图之间发生了什么，镜头怎么动"
                        : "Describe what happens between the two frames"
                      : isZh
                        ? "描述这张图接下来怎么动"
                        : "Describe how this frame should move"
                    : isZh
                      ? "描述画面、镜头，或者人物要说的话"
                      : "Describe the scene, the camera, or what is said"
                  : isZh
                    ? "描述你想要的图片"
                    : "Describe the image you want"
              }
              className={cn(
                "max-h-28 w-full min-w-0 resize-none bg-transparent py-1 text-sm leading-6 text-foreground placeholder:text-muted-foreground/80 focus:outline-none",
                collapsedOnPhone ? "min-h-8 sm:min-h-14" : "min-h-14",
              )}
            />
            {showPromptCounter ? (
              <span
                data-studio-prompt-counter
                className={cn(
                  "self-end text-xs tabular-nums",
                  promptTooLong ? "font-semibold text-destructive" : "text-muted-foreground",
                )}
              >
                {measuredPromptLength}/{promptMaxChars}
              </span>
            ) : null}
          </div>
        </div>

        <div
          className={cn(
            "mt-2 flex flex-wrap items-center gap-1.5",
            collapsedOnPhone && "max-sm:hidden",
          )}
        >
          <StudioModeSwitch locale={locale} modes={modes} value={kind} onChange={onModeChange} />

          <StudioModelPopover
            locale={locale}
            kind={kind}
            videoModels={videoModels}
            imageModels={imageModels}
            activeVideoModel={videoModel}
            activeImageModel={imageModel}
            onSelectVideoModel={onSelectVideoModel}
            onSelectImageModel={onSelectImageModel}
            quoteRuntime={quoteRuntime}
            lockedModels={lockedModels}
          />

          {kind === "video" ? (
            <>
              {videoModel.supportsReferenceMode && videoModel.supportsFramesMode ? (
                <fieldset
                  aria-label={isZh ? "视频输入模式" : "Video input mode"}
                  className="inline-flex h-8 items-center rounded-lg bg-white/[0.06] p-0.5"
                >
                  <button
                    type="button"
                    data-studio-video-mode="reference"
                    aria-pressed={videoComposerMode === "reference"}
                    onClick={() => onVideoComposerModeChange("reference")}
                    className={cn(
                      "h-7 rounded-md px-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                      videoComposerMode === "reference"
                        ? "bg-white/15 text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {isZh ? "参考" : "Ref"}
                  </button>
                  <button
                    type="button"
                    data-studio-video-mode="frames"
                    aria-pressed={videoComposerMode === "frames"}
                    onClick={() => onVideoComposerModeChange("frames")}
                    className={cn(
                      "h-7 rounded-md px-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                      videoComposerMode === "frames"
                        ? "bg-white/15 text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {videoModel.supportsStartEndFrames
                      ? isZh
                        ? "首尾帧"
                        : "Frames"
                      : isZh
                        ? "首帧"
                        : "1st Frame"}
                  </button>
                </fieldset>
              ) : null}

              {frameDrivenRatio ? (
                <span data-studio-ratio-frame-driven className={STUDIO_PILL_CLASS}>
                  {isZh ? "自适应首帧比例" : "Frame ratio"}
                </span>
              ) : (
                <StudioAspectRatioPopover
                  locale={locale}
                  value={videoAspectRatio}
                  options={availableVideoRatios}
                  onChange={(next) => onVideoAspectRatioChange(next as VideoAspectRatio)}
                />
              )}

              <StudioDurationPopover
                locale={locale}
                value={videoDuration}
                options={videoModel.durations}
                onChange={onVideoDurationChange}
                getOptionPrice={(duration) =>
                  quoteStudioVideoMicroUsd(
                    {
                      modelId: videoModel.id,
                      duration,
                      resolution: videoResolution,
                      referenceImageCount: videoReferenceCountForQuote,
                      referenceVideoSeconds: referenceVideoSecondsForQuote,
                    },
                    quoteRuntime,
                  )
                }
              />

              {videoModel.resolutions.length > 0 && videoResolution ? (
                <StudioSelectPopover
                  title={isZh ? "视频清晰度" : "Resolution"}
                  triggerLabel={VIDEO_RESOLUTION_META[videoResolution]?.label ?? videoResolution}
                  ariaLabel={isZh ? `清晰度 ${videoResolution}` : `Resolution ${videoResolution}`}
                  dataTestId="video-resolution"
                  value={videoResolution}
                  options={videoResolutionOptions}
                  onChange={onVideoResolutionChange}
                />
              ) : null}

              {videoModel.supportsAudioToggle ? (
                <label
                  htmlFor="studio-video-audio-switch"
                  data-studio-audio-switch
                  className={cn(STUDIO_PILL_CLASS, "cursor-pointer hover:bg-white/[0.1]")}
                >
                  {videoAudio ? (
                    <SpeakerHigh className="size-3.5" />
                  ) : (
                    <SpeakerSlash className="size-3.5" />
                  )}
                  <span className="hidden sm:inline">{isZh ? "原声" : "Audio"}</span>
                  <Switch
                    id="studio-video-audio-switch"
                    checked={videoAudio}
                    onCheckedChange={onVideoAudioChange}
                    aria-label={isZh ? "同步生成原声" : "Generate audio"}
                    className="h-4 w-7 data-[state=checked]:bg-primary [&>span]:size-3 [&>span]:data-[state=checked]:translate-x-3"
                  />
                </label>
              ) : videoModel.alwaysHasAudio ? (
                <span data-studio-audio-native className={STUDIO_PILL_CLASS}>
                  <SpeakerHigh className="size-3.5" />
                  <span>{isZh ? "含原声" : "Native audio"}</span>
                </span>
              ) : null}
            </>
          ) : (
            <>
              {preservesRefDims ? (
                <span className={STUDIO_PILL_CLASS}>
                  {isZh ? "沿用参考图尺寸" : "Preserves ref size"}
                </span>
              ) : !imageModel.longImage ? (
                <StudioAspectRatioPopover
                  locale={locale}
                  value={imageAspectRatio}
                  options={imageModel.ratios}
                  onChange={(next) => onImageAspectRatioChange(next as AspectRatio)}
                  supportsCustomDimensions={imageModel.supportsCustomDimensions}
                  width={imageWidth}
                  height={imageHeight}
                  onDimensionsChange={onImageDimensionsChange}
                />
              ) : null}

              {showImageResolution ? (
                <StudioSelectPopover
                  title={isZh ? "输出分辨率" : "Resolution"}
                  triggerLabel={imageSize}
                  ariaLabel={isZh ? `分辨率 ${imageSize}` : `Size ${imageSize}`}
                  dataTestId="image-size"
                  value={imageSize}
                  options={imageSizeOptions}
                  onChange={onImageSizeChange}
                />
              ) : null}

              {imageModel.supportsQuality && imageQualityOptions.length > 0 ? (
                <StudioSelectPopover
                  title={isZh ? "生成画质" : "Quality"}
                  triggerLabel={STUDIO_QUALITY_LABELS[imageQuality][locale]}
                  ariaLabel={
                    isZh
                      ? `画质 ${STUDIO_QUALITY_LABELS[imageQuality][locale]}`
                      : `Quality ${STUDIO_QUALITY_LABELS[imageQuality][locale]}`
                  }
                  dataTestId="image-quality"
                  value={imageQuality}
                  options={imageQualityOptions}
                  onChange={onImageQualityChange}
                />
              ) : null}

              {imageModel.fixedOutputCount ? (
                <span data-studio-fixed-count className={STUDIO_PILL_CLASS}>
                  <Stack className="size-3.5 text-muted-foreground" />
                  {isZh
                    ? `固定 ${imageModel.fixedOutputCount} 张`
                    : `${imageModel.fixedOutputCount} images`}
                </span>
              ) : imageCountOptions.length > 1 ? (
                <StudioSelectPopover
                  title={isZh ? "出图张数" : "Batch Count"}
                  triggerLabel={isZh ? `${imageCount} 张` : `${imageCount}x`}
                  ariaLabel={isZh ? `出图张数 ${imageCount} 张` : `Image count ${imageCount}`}
                  dataTestId="image-count"
                  value={imageCount}
                  options={imageCountOptions}
                  onChange={onImageCountChange}
                  icon={<Stack className="size-3.5 shrink-0 text-muted-foreground" />}
                  footerHint={
                    imageModel.id === NANO_BANANA_3_MODEL_ID
                      ? isZh
                        ? "8K 分辨率下自动限制为单张输出。"
                        : "8K resolution automatically limits output to 1 image."
                      : undefined
                  }
                />
              ) : imageModel.id === NANO_BANANA_3_MODEL_ID && imageSize === "8K" ? (
                <span className={STUDIO_PILL_CLASS}>
                  <Stack className="size-3.5" />
                  {isZh ? "8K 单张" : "1 image (8K)"}
                </span>
              ) : null}

              <StudioAdvancedPopover
                locale={locale}
                model={imageModel}
                background={imageBackground}
                onBackgroundChange={onImageBackgroundChange}
                midjourneyOptions={midjourneyOptions}
                onMidjourneyOptionsChange={onMidjourneyOptionsChange}
                imageSize={imageSize}
                onImageSizeChange={onImageSizeChange}
                longImageOptions={longImageOptions}
                onLongImageOptionsChange={onLongImageOptionsChange}
                referenceCount={referenceImages.length}
              />
            </>
          )}

          <button
            type="button"
            disabled={!keyNotice && submitDisabled}
            onClick={keyNotice ? openApiKeySettings : onSubmit}
            title={exactPriceTitle}
            data-studio-submit
            className="studio-cta ml-auto inline-flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-45"
          >
            {submitting ? <SpinnerGap className="size-3.5 animate-spin" /> : null}
            <span>
              {keyNotice
                ? isZh
                  ? "添加 API 密钥"
                  : "Add API key"
                : requote
                  ? isZh
                    ? "确认新价生成"
                    : "Confirm & Generate"
                  : isAuthenticated
                    ? isZh
                      ? "生成"
                      : "Generate"
                    : isZh
                      ? "登录生成"
                      : "Sign in"}
            </span>
            {formattedPrice ? (
              <span data-studio-cta-price className="tabular-nums">
                {formattedPrice}
              </span>
            ) : null}
          </button>
        </div>

        {requote ? (
          <p
            data-studio-requote-banner
            className="mt-2 flex items-center justify-between gap-2 text-[13px] text-foreground"
          >
            <span>
              {isZh
                ? `实时报价已更新：${formatQuoteUsd(requote.previousMicroUsd)} → ${formatQuoteUsd(requote.microUsd)}，请再次点击确认生成。`
                : `Live price updated: ${formatQuoteUsd(requote.previousMicroUsd)} → ${formatQuoteUsd(requote.microUsd)}. Click again to confirm.`}
            </span>
          </p>
        ) : keyNotice ? (
          <p data-studio-key-notice className="mt-2 text-[13px] text-muted-foreground">
            {keyNotice}
          </p>
        ) : showBlockingHint && blockingMessage ? (
          <div
            data-studio-blocking-message
            className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted-foreground"
          >
            <span>{blockingMessage}</span>
            {billingEnabled && quoteMicroUsd === null ? (
              <button
                type="button"
                onClick={onRefreshPrice}
                data-studio-refresh-price
                className="inline-flex items-center gap-1 rounded-md bg-white/[0.08] px-2 py-1 text-xs font-medium text-foreground hover:bg-white/[0.14]"
              >
                <ArrowClockwise className="size-3" />
                {isZh ? "刷新报价" : "Refresh price"}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
