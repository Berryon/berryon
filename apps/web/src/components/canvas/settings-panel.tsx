import type {
  AspectRatio,
  ImageBackground,
  ImageModelConfig,
  ImageQuality,
  ImageSize,
  KlingLongImageLength,
  KlingLongImageRole,
  KlingLongImageSkill,
  MidjourneyOptions,
  VideoAspectRatio,
  VideoModelConfig,
  VideoResolution,
} from "@repo/shared";
import {
  GIF_MAX_FRAME_COUNT,
  MAGI_2_MODEL_ID,
  magi2AspectRatios,
  magi2CanvasMode,
  NANO_BANANA_3_MODEL_ID,
  nanoBanana3MaxImagesForSize,
  type VideoInputMode,
  validateGifAnimationBudget,
} from "@repo/shared";
import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  ASPECT_RATIOS,
  type MediaMode,
  VIDEO_ASPECT_RATIOS,
  VIDEO_RESOLUTIONS,
} from "@/stores/ai-store-constants";
import { AspectRatioIcon } from "./aspect-ratio-icon";
import { GptImageSizeInput } from "./gpt-image-size-input";
import { LongImageSettings } from "./long-image-settings";
import { MidjourneySettings } from "./midjourney-settings";
import { VideoDurationSlider } from "./video-duration-slider";

export function PillGroup<T extends string | number>({
  options,
  value,
  onChange,
  renderLabel,
  disabled = false,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  renderLabel?: (v: T) => string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center rounded-[10px] bg-muted/55 p-0.5 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.75)]">
      {options.map((opt) => (
        <button
          type="button"
          key={String(opt)}
          disabled={disabled}
          onClick={() => onChange(opt)}
          className={`flex-1 rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors ${
            value === opt
              ? "bg-background/95 text-foreground"
              : "text-muted-foreground hover:bg-accent/85 hover:text-foreground"
          }`}
        >
          {renderLabel ? renderLabel(opt) : String(opt)}
        </button>
      ))}
    </div>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground/80">
      {children}
    </p>
  );
}

export interface ImageSettingsGifProps {
  enabled: boolean;
  frameCount: number;
  frameDurationMs: number;
  onEnabledChange: (enabled: boolean) => void;
  onFrameCountChange: (count: number) => void;
  onFrameDurationChange: (durationMs: number) => void;
}

/** Fully controlled props for ImageSettings — caller owns all state. */
export interface ImageSettingsProps {
  onAspectRatioChange?: (value: AspectRatio) => void;
  currentModel: ImageModelConfig;
  aspectRatio: AspectRatio;
  setAspectRatio: (ratio: AspectRatio) => void;
  imageSize: ImageSize;
  setImageSize: (size: ImageSize) => void;
  numberOfImages: number;
  setNumberOfImages: (num: number) => void;
  quality: ImageQuality | undefined;
  setQuality: (q: ImageQuality | undefined) => void;
  /** Native RGBA background mode (auto/transparent/opaque) for supportsBackground models. */
  background?: ImageBackground;
  setBackground?: (background: ImageBackground) => void;
  /** Custom dimensions for models with supportsCustomDimensions (e.g. gpt-image-2). */
  width: number | undefined;
  height: number | undefined;
  setDimensions?: (w: number | undefined, h: number | undefined) => void;
  setWidth: (w: number) => void;
  setHeight: (h: number) => void;
  midjourneyOptions: MidjourneyOptions;
  setMidjourneyOptions: (options: MidjourneyOptions) => void;
  hasReferenceImages: boolean;
  /** Animated GIF controls; only passed for gif-capable models (GPT Image 2.6). */
  gifSettings?: ImageSettingsGifProps;
  longImage?: {
    skill: KlingLongImageSkill;
    setSkill: (skill: KlingLongImageSkill) => void;
    length: KlingLongImageLength;
    setLength: (length: KlingLongImageLength) => void;
    singleRole: KlingLongImageRole;
    setSingleRole: (role: KlingLongImageRole) => void;
    referenceCount: number;
  };
  editableSvg?: boolean;
}

export function ImageSettings({
  onAspectRatioChange,
  currentModel,
  aspectRatio,
  setAspectRatio,
  imageSize,
  setImageSize,
  numberOfImages,
  setNumberOfImages,
  quality,
  setQuality,
  background,
  setBackground,
  width,
  height,
  setDimensions,
  setWidth,
  setHeight,
  midjourneyOptions,
  setMidjourneyOptions,
  hasReferenceImages,
  gifSettings,
  longImage,
  editableSvg = false,
}: ImageSettingsProps) {
  const { t } = useTranslation("canvas");

  const supportedSizes = currentModel.supportedSizes;
  const preservesReferenceDimensions =
    hasReferenceImages && currentModel.preservesReferenceDimensions === true;
  const showResolution =
    supportedSizes.length > 1 && !currentModel.supportsHd && !preservesReferenceDimensions;
  const maxImagesForSize =
    currentModel.id === NANO_BANANA_3_MODEL_ID
      ? nanoBanana3MaxImagesForSize(imageSize)
      : currentModel.maxImages;
  const isNb3EditableSvg = currentModel.id === NANO_BANANA_3_MODEL_ID && editableSvg;
  const showImageCount = currentModel.supportsN && maxImagesForSize > 1 && !isNb3EditableSvg;
  const showQuality = currentModel.supportsQuality === true;
  const qualityValue: ImageQuality = quality ?? "medium";
  const qualityOptions = ["low", "medium", "high"] as const;
  const showBackground =
    currentModel.supportsBackground === true && setBackground !== undefined && !isNb3EditableSvg;
  const backgroundValue: ImageBackground = background ?? "auto";
  const backgroundOptions = ["auto", "transparent", "opaque"] as const;
  const showGif = currentModel.supportsGif === true && gifSettings !== undefined;
  const gifDisabled = hasReferenceImages;
  const gifBudgetError =
    gifSettings?.enabled && !gifDisabled && aspectRatio !== "auto"
      ? validateGifAnimationBudget({
          frameCount: gifSettings.frameCount,
          height: height ?? 1024,
          width: width ?? 1024,
        })
      : null;

  const imageCountOptions = useMemo(
    () => Array.from({ length: maxImagesForSize }, (_, i) => i + 1),
    [maxImagesForSize],
  );

  if (currentModel.longImage && longImage) {
    return (
      <LongImageSettings
        skill={longImage.skill}
        setSkill={longImage.setSkill}
        length={longImage.length}
        setLength={longImage.setLength}
        singleRole={longImage.singleRole}
        setSingleRole={longImage.setSingleRole}
        referenceCount={longImage.referenceCount}
        imageSize={imageSize}
        setImageSize={setImageSize}
      />
    );
  }

  return (
    <>
      {/* Quality (only for models with supportsQuality) */}
      {showQuality && (
        <div className="px-3.5 py-3.5">
          <SectionLabel>{t("settings.quality")}</SectionLabel>
          <PillGroup
            options={qualityOptions}
            value={qualityValue}
            onChange={setQuality}
            renderLabel={(q) => t(`settings.qualityOption.${q}`)}
          />
        </div>
      )}

      {preservesReferenceDimensions && (
        <p className="border-t border-border/80 px-3.5 py-3 text-xs text-muted-foreground">
          {t("settings.referenceDimensionsPreserved")}
        </p>
      )}

      {/* Custom dimensions (gpt-image-2) OR Resolution + Aspect Ratio */}
      {!preservesReferenceDimensions &&
        (currentModel.supportsCustomDimensions ? (
          <div className={`${showQuality ? "border-t border-border/80" : ""} px-3.5 py-3.5`}>
            <SectionLabel>{t("settings.size")}</SectionLabel>
            <GptImageSizeInput
              animatedGif={gifSettings?.enabled === true && !gifDisabled}
              frameCount={gifSettings?.frameCount}
              width={width ?? 1024}
              height={height ?? 1024}
              isAuto={aspectRatio === "auto"}
              onAutoChange={() => {
                if (onAspectRatioChange) onAspectRatioChange("auto");
                else setAspectRatio("auto");
                setDimensions?.(undefined, undefined);
              }}
              onPresetChange={(ratio) =>
                onAspectRatioChange ? onAspectRatioChange(ratio) : setAspectRatio(ratio)
              }
              onChange={(w, h) => {
                if (setDimensions) {
                  setDimensions(w, h);
                  return;
                }
                setWidth(w);
                setHeight(h);
              }}
            />
          </div>
        ) : (
          <>
            {/* Resolution (only for models with multiple sizes) */}
            {showResolution && (
              <div className={`${showQuality ? "border-t border-border/80" : ""} px-3.5 py-3.5`}>
                <SectionLabel>{t("settings.resolution")}</SectionLabel>
                <PillGroup
                  options={supportedSizes as readonly ImageSize[]}
                  value={imageSize}
                  onChange={setImageSize}
                />
              </div>
            )}

            <div
              className={`${showQuality || showResolution ? "border-t border-border/80" : ""} px-3.5 py-3`}
            >
              <SectionLabel>{t("settings.aspectRatio")}</SectionLabel>
              <div className="grid grid-cols-5 gap-1.5">
                {ASPECT_RATIOS.filter((opt) =>
                  currentModel.supportedAspectRatios.includes(opt.value),
                ).map((opt) => {
                  const isActive = aspectRatio === opt.value;
                  return (
                    <button
                      type="button"
                      key={opt.value}
                      onClick={() =>
                        onAspectRatioChange
                          ? onAspectRatioChange(opt.value)
                          : setAspectRatio(opt.value)
                      }
                      className={`flex flex-col items-center gap-1 rounded-[7px] border px-1 py-2 transition-colors ${
                        isActive
                          ? "border-border bg-background/95 text-foreground"
                          : "border-border/80 bg-background/80 text-muted-foreground hover:border-border hover:bg-accent/85 hover:text-foreground"
                      }`}
                    >
                      <AspectRatioIcon ratio={opt.value} size={24} active={isActive} />
                      <span className="text-[10px] font-medium leading-none">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ))}

      {/* Background transparency mode (e.g. Nano Banana 3) */}
      {showBackground && setBackground && (
        <div className="border-t border-border/80 px-3.5 py-3.5">
          <SectionLabel>{t("settings.background")}</SectionLabel>
          <PillGroup
            options={backgroundOptions}
            value={backgroundValue}
            onChange={setBackground}
            renderLabel={(value) => t(`settings.backgroundOption.${value}`)}
          />
        </div>
      )}

      {/* Animated GIF (gif-capable models only; text-to-image only) */}
      {showGif && gifSettings && (
        <div className="border-t border-border/80 px-3.5 py-3.5">
          <SectionLabel>{t("settings.gifOutput")}</SectionLabel>
          <PillGroup
            disabled={gifDisabled}
            options={["still", "gif"] as const}
            value={gifSettings.enabled ? "gif" : "still"}
            onChange={(value) => gifSettings.onEnabledChange(value === "gif")}
            renderLabel={(value) =>
              t(value === "gif" ? "settings.gifModeGif" : "settings.gifModeStill")
            }
          />
          {gifDisabled ? (
            <p className="mt-2 text-[11px] text-muted-foreground">
              {t("settings.gifReferenceDisabled")}
            </p>
          ) : null}
          {gifSettings.enabled && !gifDisabled ? (
            <>
              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                <label className="grid gap-1 text-[11px] text-muted-foreground">
                  {t("settings.gifFrameCount")}
                  <input
                    className="h-8 rounded-[8px] border border-border bg-background px-2 text-xs text-foreground"
                    max={GIF_MAX_FRAME_COUNT}
                    min={2}
                    onChange={(event) =>
                      gifSettings.onFrameCountChange(Number(event.currentTarget.value))
                    }
                    step={1}
                    type="number"
                    value={gifSettings.frameCount}
                  />
                </label>
                <label className="grid gap-1 text-[11px] text-muted-foreground">
                  {t("settings.gifFrameDuration")}
                  <input
                    className="h-8 rounded-[8px] border border-border bg-background px-2 text-xs text-foreground"
                    max={2000}
                    min={20}
                    onChange={(event) =>
                      gifSettings.onFrameDurationChange(Number(event.currentTarget.value))
                    }
                    step={10}
                    type="number"
                    value={gifSettings.frameDurationMs}
                  />
                </label>
              </div>
              {gifBudgetError ? (
                <p className="mt-2 text-[11px] text-destructive">{gifBudgetError}</p>
              ) : null}
            </>
          ) : null}
        </div>
      )}

      {/* Number of Images (hidden when model only supports 1) */}
      {showImageCount && !(gifSettings?.enabled && !gifDisabled) && (
        <div className="border-t border-border/80 px-3.5 py-3.5">
          <SectionLabel>{t("settings.imageCount")}</SectionLabel>
          <PillGroup
            options={imageCountOptions}
            value={numberOfImages}
            onChange={setNumberOfImages}
          />
        </div>
      )}

      {(currentModel.supportsHd ||
        currentModel.supportsRaw ||
        currentModel.supportsReferenceStrength) && (
        <MidjourneySettings
          currentModel={currentModel}
          options={midjourneyOptions}
          setOptions={setMidjourneyOptions}
          setImageSize={setImageSize}
          hasReferenceImages={hasReferenceImages}
        />
      )}
    </>
  );
}

/** Fully controlled props for VideoSettings — caller owns all state. */
export interface VideoSettingsProps {
  onAspectRatioChange?: (value: VideoAspectRatio) => void;
  currentVideoModel: VideoModelConfig;
  videoAspectRatio: VideoAspectRatio;
  setVideoAspectRatio: (ratio: VideoAspectRatio) => void;
  videoDuration: number;
  setVideoDuration: (duration: number) => void;
  videoResolution: VideoResolution | undefined;
  setVideoResolution: (resolution: VideoResolution) => void;
  videoInputMode?: VideoInputMode;
  referenceCount?: number;
  supportedAspectRatios?: readonly VideoAspectRatio[];
}

export function VideoSettings({
  onAspectRatioChange,
  currentVideoModel,
  videoAspectRatio,
  setVideoAspectRatio,
  videoDuration,
  setVideoDuration,
  videoResolution,
  setVideoResolution,
  videoInputMode,
  referenceCount = 0,
  supportedAspectRatios,
}: VideoSettingsProps) {
  const { t } = useTranslation("canvas");
  const modelAspectRatios =
    currentVideoModel.id === MAGI_2_MODEL_ID && videoInputMode
      ? magi2AspectRatios(magi2CanvasMode({ videoInputMode, referenceCount }))
      : videoInputMode === "reference" && referenceCount > 0
        ? (currentVideoModel.referenceModeAspectRatios ?? currentVideoModel.supportedAspectRatios)
        : currentVideoModel.supportedAspectRatios;
  const aspectRatios = supportedAspectRatios ?? modelAspectRatios;

  const availableAspectRatios = VIDEO_ASPECT_RATIOS.filter((opt) =>
    aspectRatios.includes(opt.value),
  );
  useEffect(() => {
    const fallback = availableAspectRatios[0]?.value;
    if (fallback && !aspectRatios.includes(videoAspectRatio)) setVideoAspectRatio(fallback);
  }, [aspectRatios, availableAspectRatios, setVideoAspectRatio, videoAspectRatio]);
  const availableDurations = currentVideoModel.supportedDurations;
  const availableResolutions = currentVideoModel.supportedResolutions;
  const selectedVideoResolution = videoResolution ?? availableResolutions?.[0];

  return (
    <>
      <div className="px-3.5 py-3.5">
        <SectionLabel>{t("settings.aspectRatio")}</SectionLabel>
        <div className="grid grid-cols-3 gap-1.5">
          {availableAspectRatios.map((opt) => {
            const isActive = videoAspectRatio === opt.value;
            return (
              <button
                type="button"
                key={opt.value}
                onClick={() =>
                  onAspectRatioChange
                    ? onAspectRatioChange(opt.value)
                    : setVideoAspectRatio(opt.value)
                }
                className={`flex flex-col items-center gap-1 rounded-[7px] border px-2 py-2.5 transition-colors ${
                  isActive
                    ? "border-border bg-background/95 text-foreground"
                    : "border-border/80 bg-background/80 text-muted-foreground hover:border-border hover:bg-accent/85 hover:text-foreground"
                }`}
              >
                <AspectRatioIcon ratio={opt.value} size={28} active={isActive} />
                <span className="text-[10px] font-medium leading-none">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-border/80 px-3.5 py-3.5">
        <SectionLabel>{t("settings.duration")}</SectionLabel>
        <VideoDurationSlider
          value={videoDuration}
          options={availableDurations}
          onChange={setVideoDuration}
          ariaLabel={t("settings.duration")}
        />
      </div>

      {availableResolutions && selectedVideoResolution && (
        <div className="border-t border-border/80 px-3.5 py-3.5">
          <SectionLabel>{t("settings.videoResolution")}</SectionLabel>
          <PillGroup
            options={VIDEO_RESOLUTIONS.filter((opt) =>
              availableResolutions.includes(opt.value),
            ).map((opt) => opt.value)}
            value={selectedVideoResolution}
            onChange={setVideoResolution}
            renderLabel={(resolution) => t(`settings.videoResolutionOption.${resolution}`)}
          />
        </div>
      )}
    </>
  );
}

/** Fully controlled props for SettingsPanel — caller owns all state. */
export interface SettingsPanelProps {
  align?: "left" | "right";
  placement?: "top" | "bottom";
  surface?: "glass" | "solid";
  embedded?: boolean;
  onImageAspectRatioChange?: (value: AspectRatio) => void;
  onVideoAspectRatioChange?: (value: VideoAspectRatio) => void;
  mediaMode: MediaMode;
  imageSettingsProps: Omit<ImageSettingsProps, "onAspectRatioChange">;
  videoSettingsProps: Omit<VideoSettingsProps, "onAspectRatioChange">;
}

export function SettingsPanel({
  align = "left",
  placement = "top",
  surface = "glass",
  embedded = false,
  onImageAspectRatioChange,
  onVideoAspectRatioChange,
  mediaMode,
  imageSettingsProps,
  videoSettingsProps,
}: SettingsPanelProps) {
  const surfaceClass =
    surface === "solid"
      ? "border-border bg-[hsl(var(--popover))] shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
      : "border-border/80 bg-popover/95 backdrop-blur-xl";
  const containerClass = embedded
    ? "relative w-full"
    : `absolute z-200 w-72 rounded-[12px] border ${surfaceClass} ${
        placement === "top" ? "bottom-full mb-3" : "top-full mt-3"
      } ${align === "right" ? "right-0" : "left-0"}`;

  return (
    <div className={containerClass}>
      {!embedded && surface === "glass" ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-12 rounded-t-[12px] bg-[linear-gradient(180deg,hsl(var(--background)/0.72),transparent)]" />
      ) : null}
      <div className={embedded ? "relative" : "relative overflow-hidden rounded-[12px]"}>
        {mediaMode === "video" ? (
          <VideoSettings onAspectRatioChange={onVideoAspectRatioChange} {...videoSettingsProps} />
        ) : (
          <ImageSettings onAspectRatioChange={onImageAspectRatioChange} {...imageSettingsProps} />
        )}
      </div>
    </div>
  );
}
