import { MediaModeSelect } from "@/components/canvas/media-mode-select";
import { ModelSelect } from "@/components/canvas/model-select";
import { SettingsPanel } from "@/components/canvas/settings-panel";
import {
  type GenerationParams,
  clampImageParamsForModel,
  clampVideoParamsForModel,
  getGenerationSettingsSummary,
  getVideoRequestResolution,
} from "@/lib/generation-params";
import { getModelIcon } from "@/lib/model-icons";
import {
  ArrowUp,
  CaretDownIcon,
  ImageSquare,
  LightningIcon,
  Plus,
  Sparkle,
  X,
} from "@phosphor-icons/react";
import {
  type AspectRatio,
  type ImageQuality,
  type ImageSize,
  type VideoAspectRatio,
  type VideoResolution,
  quoteImageCredits,
  quoteVideoCredits,
  validateGptImage2Dimensions,
} from "@repo/shared";
import { motion } from "framer-motion";
import type { Dispatch, DragEvent, SetStateAction } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

interface HomePromptPanelProps {
  currentPrompt: string;
  setCurrentPrompt: (value: string) => void;
  generationParams: GenerationParams;
  setGenerationParams: Dispatch<SetStateAction<GenerationParams>>;
  isCreating: boolean;
  onCreate: () => void;
  referenceFile: HomePromptReferenceFile | null;
  requiresReference: boolean;
  onPickReferenceFile: () => void;
  onReferenceFileDrop: (file: File) => void;
  onClearReferenceFile: () => void;
}

interface HomePromptReferenceFile {
  file: File;
  previewUrl: string;
}

const FEATURED_MODELS: { id: string; provider: string; label: string }[] = [
  { id: "nano-banana-2", provider: "fal", label: "Nano Banana 2" },
  { id: "nano-banana-pro", provider: "fal", label: "Nano Banana Pro" },
  { id: "seedream-5-lite", provider: "fal", label: "Seedream 5" },
  { id: "gpt-image-2", provider: "openai", label: "GPT Image 2" },
  { id: "kling-v3-pro", provider: "fal", label: "Kling 3 Pro" },
  { id: "seedance-2.0", provider: "fal", label: "Seedance 2.0" },
];

export function HomePromptPanel({
  currentPrompt,
  setCurrentPrompt,
  generationParams,
  setGenerationParams,
  isCreating,
  onCreate,
  referenceFile,
  requiresReference,
  onPickReferenceFile,
  onReferenceFileDrop,
  onClearReferenceFile,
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
    currentModel.supportsCustomDimensions === true &&
    (!width || !height || validateGptImage2Dimensions(width, height) !== null);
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
      const file = Array.from(event.dataTransfer.files).find((item) =>
        item.type.startsWith("image/"),
      );
      if (!file) return;
      event.preventDefault();
      setIsDraggingReference(false);
      onReferenceFileDrop(file);
    },
    [onReferenceFileDrop],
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
      <div className="mx-auto max-w-2xl">
        <div
          className={`relative z-20 rounded-2xl border p-3 shadow-[0_24px_70px_rgba(0,0,0,0.28)] backdrop-blur-xl transition-colors ${promptSurfaceClass}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div className="relative">
            <textarea
              value={currentPrompt}
              onChange={(e) => setCurrentPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && currentPrompt.trim()) {
                  e.preventDefault();
                  onCreate();
                }
              }}
              placeholder={t("home.promptPlaceholder")}
              rows={3}
              className="w-full resize-none rounded-xl bg-secondary/40 px-4 py-3 text-sm leading-7 text-foreground outline-none placeholder:text-muted-foreground/70"
            />
          </div>

          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <MediaModeSelect
                mediaMode={mediaMode}
                setMediaMode={(mode) => updateParam("mediaMode", mode)}
              />

              <ReferenceUploadControl
                referenceFile={referenceFile}
                requiresReference={requiresReference}
                onPickReferenceFile={onPickReferenceFile}
                onClearReferenceFile={onClearReferenceFile}
              />

              <div className="relative" ref={settingsRef}>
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
                      setDimensions: (nextWidth: number, nextHeight: number) =>
                        setGenerationParams((prev) => ({
                          ...prev,
                          width: nextWidth,
                          height: nextHeight,
                        })),
                      setWidth: (nextWidth: number) => updateParam("width", nextWidth),
                      setHeight: (nextHeight: number) => updateParam("height", nextHeight),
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

        {/* Powered by — featured models */}
        <div className="relative left-1/2 mt-6 flex w-[min(100vw-2rem,56rem)] -translate-x-1/2 flex-col items-center gap-2.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground/70">
            {t("home.poweredBy")}
          </p>
          <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            {FEATURED_MODELS.map((model) => {
              const Icon = getModelIcon(model.id, model.provider).Mono;
              return (
                <li
                  key={model.id}
                  className="flex items-center gap-1.5 text-xs text-muted-foreground/80"
                >
                  <Icon size={14} className="shrink-0" />
                  <span>{model.label}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </motion.div>
  );
}

function ReferenceUploadControl({
  referenceFile,
  requiresReference,
  onPickReferenceFile,
  onClearReferenceFile,
}: {
  referenceFile: HomePromptReferenceFile | null;
  requiresReference: boolean;
  onPickReferenceFile: () => void;
  onClearReferenceFile: () => void;
}) {
  const { t } = useTranslation("projects");

  if (referenceFile) {
    return (
      <div className="flex h-8 max-w-full items-center gap-2 rounded-[9px] border border-border bg-background/85 py-1 pl-1 pr-1.5 sm:max-w-[15rem]">
        <div
          role="img"
          aria-label={t("home.referenceUpload.previewAlt")}
          className="h-6 w-6 shrink-0 rounded-[6px] bg-cover bg-center"
          style={{ backgroundImage: `url(${referenceFile.previewUrl})` }}
        />
        <span className="min-w-0 max-w-[9rem] truncate text-xs font-medium text-foreground">
          {referenceFile.file.name}
        </span>
        <button
          type="button"
          onClick={onClearReferenceFile}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label={t("home.referenceUpload.remove")}
        >
          <X className="h-3.5 w-3.5" weight="bold" />
        </button>
      </div>
    );
  }

  const uploadLabel = requiresReference
    ? t("home.referenceUpload.requiredCta")
    : t("home.referenceUpload.addCta");
  const buttonClass = requiresReference
    ? "border-foreground/45 bg-background text-foreground hover:bg-muted"
    : "border-border bg-muted/65 text-muted-foreground hover:bg-accent/85 hover:text-foreground";

  return (
    <button
      type="button"
      onClick={onPickReferenceFile}
      className={`flex h-8 items-center gap-1.5 rounded-[9px] border px-2.5 text-xs font-medium transition-colors ${buttonClass}`}
      title={uploadLabel}
    >
      {requiresReference ? (
        <Plus className="h-3.5 w-3.5" weight="bold" />
      ) : (
        <ImageSquare className="h-3.5 w-3.5" />
      )}
      <span>{uploadLabel}</span>
    </button>
  );
}
