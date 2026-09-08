import {
  ArrowRightIcon,
  ArrowUp,
  CaretDownIcon,
  ImageSquare,
  LightningIcon,
  PaletteIcon,
  Sparkle,
} from "@phosphor-icons/react";
import {
  type AspectRatio,
  type ImageQuality,
  type ImageSize,
  quoteImageCredits,
  quoteVideoCredits,
  type VideoAspectRatio,
  type VideoResolution,
} from "@repo/shared";
import { motion } from "framer-motion";
import type { Dispatch, DragEvent, SetStateAction } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { MediaModeSelect } from "@/components/canvas/media-mode-select";
import { ModelSelect } from "@/components/canvas/model-select";
import {
  MAX_VISIBLE_REFERENCE_STACK_ITEMS,
  ReferenceImageStack,
  type RefImage,
} from "@/components/canvas/reference-image-stack";
import { SettingsPanel } from "@/components/canvas/settings-panel";
import {
  clampImageParamsForModel,
  clampVideoParamsForModel,
  type GenerationParams,
  getGenerationSettingsSummary,
  getVideoRequestResolution,
} from "@/lib/generation-params";
import { ROUTES } from "@/lib/routes";
import { isHomePromptDimensionsInvalid, shouldSubmitHomePrompt } from "./home-prompt-panel-utils";

interface HomePromptPanelProps {
  currentPrompt: string;
  setCurrentPrompt: (value: string) => void;
  generationParams: GenerationParams;
  setGenerationParams: Dispatch<SetStateAction<GenerationParams>>;
  isCreating: boolean;
  onCreate: () => void;
  referenceFiles: HomePromptReferenceFile[];
  requiresReference: boolean;
  onPickReferenceFile: () => void;
  onReferenceFilesDrop: (files: File[]) => void;
  onRemoveReferenceFile: (id: string) => void;
}

interface HomePromptReferenceFile {
  id: string;
  file?: File;
  previewUrl: string;
  uploadedUrl?: string;
  status: "uploading" | "ready" | "failed";
}

export function HomePromptPanel({
  currentPrompt,
  setCurrentPrompt,
  generationParams,
  setGenerationParams,
  isCreating,
  onCreate,
  referenceFiles,
  requiresReference,
  onPickReferenceFile,
  onReferenceFilesDrop,
  onRemoveReferenceFile,
}: HomePromptPanelProps) {
  const { t } = useTranslation("projects");
  const { t: tCanvas } = useTranslation("canvas");
  const [showSettings, setShowSettings] = useState(false);
  const [isDraggingReference, setIsDraggingReference] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const {
    currentModel,
    currentVideoModel,
    mediaMode,
    aspectRatio,
    videoAspectRatio,
    imageSize,
    numberOfImages,
    videoDuration,
    videoResolution,
    quality,
    width,
    height,
    midjourneyOptions,
  } = generationParams;
  const isVideo = mediaMode === "video";

  const setCurrentModel = useCallback(
    (model: GenerationParams["currentModel"]) => {
      setGenerationParams((prev) => {
        const clamped = clampImageParamsForModel(model, {
          aspectRatio: prev.aspectRatio,
          imageSize: prev.imageSize,
          numberOfImages: prev.numberOfImages,
          quality: prev.quality,
          width: prev.width,
          height: prev.height,
          midjourneyOptions: prev.midjourneyOptions,
        });
        return { ...prev, currentModel: model, ...clamped };
      });
    },
    [setGenerationParams],
  );

  const setCurrentVideoModel = useCallback(
    (model: GenerationParams["currentVideoModel"]) => {
      setGenerationParams((prev) => {
        const clamped = clampVideoParamsForModel(model, {
          videoAspectRatio: prev.videoAspectRatio,
          videoInputMode: prev.videoInputMode,
          videoDuration: prev.videoDuration,
          videoResolution: prev.videoResolution,
        });

        return {
          ...prev,
          currentVideoModel: model,
          ...clamped,
        };
      });
    },
    [setGenerationParams],
  );

  const updateParam = useCallback(
    <K extends keyof GenerationParams>(key: K, value: GenerationParams[K]) => {
      setGenerationParams((prev) => ({ ...prev, [key]: value }));
    },
    [setGenerationParams],
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setShowSettings(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const credits = isVideo
    ? quoteVideoCredits({
        modelId: currentVideoModel.id,
        duration: videoDuration,
        resolution: getVideoRequestResolution(currentVideoModel, videoResolution),
      }).finalCredits
    : quoteImageCredits({
        modelId: currentModel.id,
        imageSize,
        numberOfImages,
        quality,
        aspectRatio,
        width,
        height,
      }).finalCredits;

  const dimsInvalid =
    !isVideo &&
    isHomePromptDimensionsInvalid({
      supportsCustomDimensions: currentModel.supportsCustomDimensions === true,
      aspectRatio,
      width,
      height,
    });
  const canCreate = currentPrompt.trim().length > 0 && !isCreating && !dimsInvalid;
  const settingsSummary = getGenerationSettingsSummary(generationParams);
  const promptSurfaceClass = isDraggingReference
    ? "border-ring bg-card"
    : "border-border/80 bg-card/90";

  const handleDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    const hasImage = Array.from(event.dataTransfer.items).some((item) =>
      item.type.startsWith("image/"),
    );
    if (!hasImage) return;
    event.preventDefault();
    setIsDraggingReference(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDraggingReference(false);
  }, []);

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      const files = Array.from(event.dataTransfer.files).filter((item) =>
        item.type.startsWith("image/"),
      );
      if (files.length === 0) return;
      event.preventDefault();
      setIsDraggingReference(false);
      onReferenceFilesDrop(files);
    },
    [onReferenceFilesDrop],
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="relative z-20"
    >
      {/* Hero */}
      <div className="mb-6 pt-6 text-center sm:pt-10">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("home.title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("home.description")}</p>
      </div>

      {/* Prompt input */}
      <div className="mx-auto max-w-2xl" inert={isCreating} aria-busy={isCreating}>
        <div
          className={`relative z-20 rounded-2xl border p-3 shadow-[0_24px_70px_rgba(0,0,0,0.28)] backdrop-blur-xl transition-colors ${promptSurfaceClass}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div className="flex items-start gap-3 rounded-xl bg-secondary/40 px-4 py-3">
            <div className="shrink-0 pt-0.5">
              <ReferenceUploadControl
                referenceFiles={referenceFiles}
                requiresReference={requiresReference}
                onPickReferenceFile={onPickReferenceFile}
                onRemoveReferenceFile={onRemoveReferenceFile}
              />
            </div>
            <textarea
              value={currentPrompt}
              onChange={(e) => setCurrentPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (shouldSubmitHomePrompt(e.nativeEvent, canCreate)) {
                  e.preventDefault();
                  onCreate();
                }
              }}
              placeholder={t("home.promptPlaceholder")}
              rows={3}
              className="min-h-[84px] min-w-0 flex-1 resize-none bg-transparent text-sm leading-7 text-foreground outline-hidden placeholder:text-muted-foreground/70"
            />
          </div>

          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex flex-wrap items-center gap-2" ref={settingsRef}>
              <MediaModeSelect
                mediaMode={mediaMode}
                setMediaMode={(mode) => updateParam("mediaMode", mode)}
              />

              <div>
                <button
                  type="button"
                  onClick={() => setShowSettings(!showSettings)}
                  className={`flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-xs transition-colors ${
                    showSettings
                      ? "bg-background/95 text-foreground"
                      : "bg-muted/65 text-muted-foreground hover:bg-accent/85 hover:text-foreground"
                  }`}
                >
                  <span className="font-medium">{settingsSummary}</span>
                  <CaretDownIcon className="h-3 w-3" />
                </button>
                {showSettings && (
                  <SettingsPanel
                    align="left"
                    placement="bottom"
                    surface="solid"
                    mediaMode={mediaMode}
                    imageSettingsProps={{
                      currentModel,
                      aspectRatio,
                      setAspectRatio: (ratio: AspectRatio) => updateParam("aspectRatio", ratio),
                      imageSize,
                      setImageSize: (size: ImageSize) => updateParam("imageSize", size),
                      numberOfImages,
                      setNumberOfImages: (num: number) => updateParam("numberOfImages", num),
                      quality,
                      setQuality: (q: ImageQuality | undefined) => updateParam("quality", q),
                      width,
                      height,
                      setDimensions: (
                        nextWidth: number | undefined,
                        nextHeight: number | undefined,
                      ) =>
                        setGenerationParams((prev) => ({
                          ...prev,
                          width: nextWidth,
                          height: nextHeight,
                        })),
                      setWidth: (nextWidth: number) => updateParam("width", nextWidth),
                      setHeight: (nextHeight: number) => updateParam("height", nextHeight),
                      midjourneyOptions,
                      setMidjourneyOptions: (options) => updateParam("midjourneyOptions", options),
                      hasReferenceImages: referenceFiles.some(
                        (reference) => reference.status === "ready",
                      ),
                    }}
                    videoSettingsProps={{
                      currentVideoModel,
                      videoAspectRatio,
                      setVideoAspectRatio: (ratio: VideoAspectRatio) =>
                        updateParam("videoAspectRatio", ratio),
                      videoDuration,
                      setVideoDuration: (duration: number) =>
                        updateParam("videoDuration", duration),
                      videoResolution,
                      setVideoResolution: (resolution: VideoResolution) =>
                        updateParam("videoResolution", resolution),
                    }}
                  />
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 sm:justify-end">
              <ModelSelect
                placement="bottom"
                surface="solid"
                className="justify-between border-transparent bg-muted/70"
                mediaMode={mediaMode}
                currentModel={currentModel}
                currentVideoModel={currentVideoModel}
                onMediaModeChange={(mode) => updateParam("mediaMode", mode)}
                onModelChange={setCurrentModel}
                onVideoModelChange={setCurrentVideoModel}
              />

              <button
                type="button"
                onClick={onCreate}
                disabled={!canCreate}
                className="flex h-9 items-center gap-1.5 rounded-full bg-primary px-3 text-primary-foreground transition-opacity hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-30"
                title={
                  isVideo ? tCanvas("actionBar.generateVideo") : tCanvas("actionBar.generateImage")
                }
              >
                {isCreating ? (
                  <Sparkle className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <LightningIcon className="h-3.5 w-3.5 text-yellow-400" weight="fill" />
                    <span className="text-xs font-medium">{credits}</span>
                    <ArrowUp className="h-4 w-4" weight="bold" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        <p className="mt-2 text-center text-xs text-muted-foreground">{t("home.promptHint")}</p>
        <div className="mx-auto mt-4 flex w-fit max-w-full items-center gap-2 rounded-full border border-border/70 bg-card/65 px-3 py-2 text-xs text-muted-foreground">
          <PaletteIcon className="h-3.5 w-3.5 shrink-0 text-foreground" aria-hidden="true" />
          <span className="min-w-0">
            <span className="font-medium text-foreground">{t("home.brandKitIntro.label")}</span>
            <span className="hidden sm:inline"> · {t("home.brandKitIntro.description")}</span>
          </span>
          <Link
            to={ROUTES.BRAND_KITS}
            className="inline-flex shrink-0 items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("home.brandKitIntro.action")}
            <ArrowRightIcon className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </motion.div>
  );
}

function ReferenceUploadControl({
  referenceFiles,
  requiresReference,
  onPickReferenceFile,
  onRemoveReferenceFile,
}: {
  referenceFiles: HomePromptReferenceFile[];
  requiresReference: boolean;
  onPickReferenceFile: () => void;
  onRemoveReferenceFile: (id: string) => void;
}) {
  const { t } = useTranslation("projects");
  const uploadLabel = requiresReference
    ? t("home.referenceUpload.requiredCta")
    : t("home.referenceUpload.addCta");
  const refs = referenceFiles.map(
    (reference) =>
      ({
        id: reference.id,
        src: reference.uploadedUrl ?? reference.previewUrl,
        file: reference.file,
        locked: false,
        status: reference.status,
      }) satisfies RefImage,
  );

  return (
    <ReferenceImageStack
      refs={refs}
      onRemove={onRemoveReferenceFile}
      addLabel={uploadLabel}
      removeLabel={t("home.referenceUpload.remove")}
      lockedLabel={t("home.referenceUpload.previewAlt")}
      limitLabel={t("home.referenceUpload.limit", {
        count: MAX_VISIBLE_REFERENCE_STACK_ITEMS,
      })}
      maxRefs={MAX_VISIBLE_REFERENCE_STACK_ITEMS}
      empty
      variant="portrait"
      addMenuItems={[
        {
          id: "upload",
          label: uploadLabel,
          icon: <ImageSquare className="h-4 w-4" />,
          onSelect: onPickReferenceFile,
        },
      ]}
    />
  );
}
