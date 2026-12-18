import {
  ArrowRightIcon,
  ArrowsClockwiseIcon,
  CaretUpIcon,
  FilmStripIcon,
  LightningIcon,
  MagicWandIcon,
  XIcon,
} from "@phosphor-icons/react";
import {
  type AspectRatio,
  type ImageBackground,
  type ImageQuality,
  type ImageSize,
  type KlingLongImageLength,
  type KlingLongImageRole,
  type KlingLongImageSkill,
  type MidjourneyOptions,
  NANO_BANANA_3_MODEL_ID,
  type VideoAspectRatio,
  type VideoInputMode,
  type VideoResolution,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { MoodboardPicker } from "@/components/moodboards/moodboard-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { MentionItem } from "@/hooks/use-mention-items";
import type { SelectionState } from "@/hooks/use-selection-state";
import { billingEnabled, useCostLabel } from "@/lib/billing-display";
import type { ImageModel, MediaMode, VideoModelOption } from "@/stores/ai-store-constants";
import type { CanvasQuickEditMode } from "./canvas-remix";
import { QUICK_EDIT_CHIP_KEYS } from "./floating-action-bar-utils";
import { type ModelOptionListProps, ModelSelect } from "./model-select";
import { Nb3EditableLayersPill } from "./nb3-output-mode-section";
import { PromptEditor } from "./prompt-editor";
import { PromptLibraryPopover } from "./prompt-library-popover";
import { ReferenceImageRow, type RefImage } from "./reference-image-row";
import { SettingsPanel } from "./settings-panel";
import { StartEndFrameRow } from "./start-end-frame-row";
import { VideoInputModeSelect } from "./video-input-mode-select";

interface FloatingActionBarSurfaceProps {
  projectId: string | null;
  selection: SelectionState;
  editMode: "normal" | "inpaint";
  mediaMode: MediaMode;
  setMediaMode: (mode: MediaMode) => void;
  // Per-selection generation params + setters (owned by FloatingActionBar)
  currentModel: ImageModel;
  currentVideoModel: VideoModelOption;
  setCurrentModel: (model: ImageModel) => void;
  setCurrentVideoModel: (model: VideoModelOption) => void;
  aspectRatio: AspectRatio;
  setAspectRatio: (ratio: AspectRatio) => void;
  imageSize: ImageSize;
  setImageSize: (size: ImageSize) => void;
  numberOfImages: number;
  setNumberOfImages: (num: number) => void;
  quality: ImageQuality | undefined;
  setQuality: (q: ImageQuality | undefined) => void;
  background?: ImageBackground;
  setBackground?: (background: ImageBackground) => void;
  width: number | undefined;
  height: number | undefined;
  setDimensions: (w: number | undefined, h: number | undefined) => void;
  setWidth: (w: number) => void;
  setHeight: (h: number) => void;
  midjourneyOptions: MidjourneyOptions;
  setMidjourneyOptions: (options: MidjourneyOptions) => void;
  animatedGif: boolean;
  setAnimatedGif: (enabled: boolean) => void;
  gifFrameCount: number;
  setGifFrameCount: (count: number) => void;
  gifFrameDurationMs: number;
  setGifFrameDurationMs: (durationMs: number) => void;
  dimsInvalid: boolean;
  videoAspectRatio: VideoAspectRatio;
  setVideoAspectRatio: (ratio: VideoAspectRatio) => void;
  videoInputMode: VideoInputMode;
  setVideoInputMode: (mode: VideoInputMode) => void;
  videoDuration: number;
  setVideoDuration: (duration: number) => void;
  videoResolution: VideoResolution | undefined;
  setVideoResolution: (resolution: VideoResolution) => void;
  prompt: string;
  setPrompt: (value: string) => void;
  handleSubmit: () => void;
  getPlaceholder: () => string;
  settingsSummary: string;
  showSettings: boolean;
  setShowSettings: (value: boolean) => void;
  handleImageAspectRatioChange: (value: AspectRatio) => void;
  handleVideoAspectRatioChange: (value: VideoAspectRatio) => void;
  isVideo: boolean;
  isInpainting: boolean;
  /** Quote for the current settings, in micro-USD. */
  microUsd: number | null;
  quoteMicroUsd?: ModelOptionListProps["quoteMicroUsd"];
  quoteUnavailable?: boolean;
  handleGenerate: () => void;
  handleInpaint: () => void;
  refImages: RefImage[];
  maxReferenceImages?: number;
  onSwapStartEndFrames: () => void;
  onReorderRefs: (activeId: string, overId: string) => void;
  onRemoveRef: (id: string) => void;
  onUploadRef: (slotIndex?: number) => void;
  onPickFromCanvas: (slotIndex?: number) => void;
  mentionItems: MentionItem[];
  isRemixMode: boolean;
  remixReferenceCount: number;
  onExitRemix: () => void;
  /** Universal Quick edit (`image`) / Motion (`video`); null when the bar is in a plain mode. */
  quickEditMode?: CanvasQuickEditMode | null;
  onExitQuickEdit?: () => void;
  promptFocusRequestKey?: number | string;
  longImage?: {
    skill: KlingLongImageSkill;
    setSkill: (skill: KlingLongImageSkill) => void;
    length: KlingLongImageLength;
    setLength: (length: KlingLongImageLength) => void;
    singleRole: KlingLongImageRole;
    setSingleRole: (role: KlingLongImageRole) => void;
  };
  editableSvg?: boolean;
  onEditableSvgChange?: (enabled: boolean) => void;
}

export function FloatingActionBarSurface({
  projectId,
  selection,
  editMode,
  mediaMode,
  setMediaMode,
  currentModel,
  currentVideoModel,
  setCurrentModel,
  setCurrentVideoModel,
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
  animatedGif,
  setAnimatedGif,
  gifFrameCount,
  setGifFrameCount,
  gifFrameDurationMs,
  setGifFrameDurationMs,
  dimsInvalid,
  videoAspectRatio,
  setVideoAspectRatio,
  videoInputMode,
  setVideoInputMode,
  videoDuration,
  setVideoDuration,
  videoResolution,
  setVideoResolution,
  prompt,
  setPrompt,
  handleSubmit,
  getPlaceholder,
  settingsSummary,
  showSettings,
  setShowSettings,
  handleImageAspectRatioChange,
  handleVideoAspectRatioChange,
  isVideo,
  isInpainting,
  microUsd,
  quoteMicroUsd,
  quoteUnavailable = false,
  handleGenerate,
  handleInpaint,
  refImages,
  maxReferenceImages,
  onSwapStartEndFrames,
  onReorderRefs,
  onRemoveRef,
  onUploadRef,
  onPickFromCanvas,
  mentionItems,
  isRemixMode,
  remixReferenceCount,
  onExitRemix,
  quickEditMode = null,
  onExitQuickEdit,
  promptFocusRequestKey,
  longImage,
  editableSvg,
  onEditableSvgChange,
}: FloatingActionBarSurfaceProps) {
  const { t } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const isInpaintMode = editMode === "inpaint";
  const controlSurfaceClass = "border-border/80 bg-popover/75 backdrop-blur-md";
  const controlButtonClass =
    "bg-muted/65 text-muted-foreground hover:bg-accent/85 hover:text-foreground";
  const controlButtonActiveClass = "bg-background/95 text-foreground";
  const showStartEndFrames = isVideo && videoInputMode === "start-end";
  const showReferenceImageRow = !showStartEndFrames && !(isRemixMode && refImages.length === 0);
  const generateTitle = isVideo ? t("actionBar.generateVideo") : t("actionBar.generateImage");
  const isQuickEditMode = quickEditMode !== null && !isRemixMode;
  const QuickEditIcon = isVideo ? FilmStripIcon : MagicWandIcon;
  const showQuickEditChips = isQuickEditMode && !isInpaintMode && !isVideo && !prompt.trim();

  return (
    <div className={`relative overflow-visible rounded-[16px] border ${controlSurfaceClass}`}>
      {!isInpaintMode && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-12 rounded-t-[16px] bg-[linear-gradient(180deg,hsl(var(--background)/0.72),transparent)]" />
      )}
      {isInpaintMode && (
        <div className="relative px-3.5 py-2">
          <p className="text-sm text-muted-foreground">{t("actionBar.inpaintModeHint")}</p>
        </div>
      )}

      {isRemixMode && !isInpaintMode && (
        <div className="relative flex items-center justify-between border-b border-border/70 px-3.5 py-2">
          <div className="flex min-w-0 items-center gap-2 text-xs text-foreground">
            <ArrowsClockwiseIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="font-medium">{t("actionBar.remixMode")}</span>
            <span className="truncate text-muted-foreground">
              {t("actionBar.remixInheritedReferences", { count: remixReferenceCount })}
            </span>
          </div>
          <button
            type="button"
            onClick={onExitRemix}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground"
            title={t("actionBar.exitRemix")}
            aria-label={t("actionBar.exitRemix")}
          >
            <XIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {isQuickEditMode && !isInpaintMode && (
        <div className="relative flex items-center justify-between border-b border-border/70 px-3.5 py-2">
          <div className="flex min-w-0 items-center gap-2 text-xs text-foreground">
            <QuickEditIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="font-medium">
              {t(isVideo ? "imageTools.motion" : "imageTools.quickEdit")}
            </span>
            <span className="truncate text-muted-foreground">
              {t(isVideo ? "imageTools.motionHint" : "imageTools.quickEditHint")}
            </span>
          </div>
          <button
            type="button"
            onClick={onExitQuickEdit}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground"
            title={t("imageTools.exitMode")}
            aria-label={t("imageTools.exitMode")}
          >
            <XIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Reference images row (locked from selection + manual uploads/picks) */}
      {editMode !== "inpaint" && (
        <>
          {isVideo && (
            <VideoInputModeSelect
              model={currentVideoModel}
              value={videoInputMode}
              onChange={setVideoInputMode}
            />
          )}
          {showStartEndFrames && (
            <StartEndFrameRow
              refs={refImages}
              onRemove={onRemoveRef}
              onUpload={onUploadRef}
              onPickFromCanvas={onPickFromCanvas}
              onSwap={onSwapStartEndFrames}
            />
          )}
          {showReferenceImageRow && (
            <ReferenceImageRow
              refs={refImages}
              onRemove={onRemoveRef}
              onReorder={onReorderRefs}
              onUpload={() => onUploadRef()}
              onPickFromCanvas={() => onPickFromCanvas()}
              maxRefs={maxReferenceImages}
              empty={!isRemixMode && (!isVideo || refImages.length === 0)}
              hideAddWhenFull={isRemixMode || (isVideo && videoInputMode === "first-frame")}
            />
          )}
        </>
      )}

      {selection.type === "single-placeholder" && editMode !== "inpaint" && (
        <div className="relative px-3.5 py-2">
          <div className="text-[11px] text-muted-foreground">
            {t("actionBar.continuePlaceholder")}
          </div>
        </div>
      )}

      {/* Prompt editor with @mention support */}
      <div className="px-3.5 pt-2 pb-1">
        <div className="relative rounded-[10px] bg-muted/60 px-3.5 py-2.5 pr-11 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.7)]">
          <PromptEditor
            value={prompt}
            onChange={setPrompt}
            onSubmit={handleSubmit}
            placeholder={getPlaceholder()}
            mentionItems={mentionItems}
            focusRequestKey={promptFocusRequestKey}
          />
          <div className="absolute right-2 top-2">
            <PromptLibraryPopover
              currentPrompt={prompt}
              onSelectPrompt={setPrompt}
              onAppendPrompt={(assetPrompt) => {
                setPrompt(`${prompt.trim()}\n\n${assetPrompt}`);
              }}
            />
          </div>
        </div>
      </div>

      {showQuickEditChips && (
        <div className="flex flex-wrap gap-1.5 px-3.5 pb-1">
          {QUICK_EDIT_CHIP_KEYS.map((key) => {
            const text = t(`imageTools.quickEditChips.${key}`);
            return (
              <button
                key={key}
                type="button"
                onClick={() => setPrompt(text)}
                className="max-w-full truncate rounded-full border border-border/70 bg-muted/50 px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
              >
                {text}
              </button>
            );
          })}
        </div>
      )}

      <div className="relative flex items-center justify-between whitespace-nowrap px-3 py-1.5 max-md:flex-wrap max-md:gap-1">
        <div className="flex items-center gap-2">
          {isRemixMode ? (
            <span className="px-2.5 text-xs font-medium text-muted-foreground">
              {currentModel.name} · {settingsSummary}
            </span>
          ) : (
            <Popover open={showSettings} onOpenChange={setShowSettings}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={`flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-xs transition-colors ${
                    showSettings ? controlButtonActiveClass : controlButtonClass
                  }`}
                >
                  <span className="font-medium">{settingsSummary}</span>
                  <CaretUpIcon className="h-3 w-3" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                side="top"
                align="start"
                sideOffset={12}
                collisionPadding={12}
                style={{ zIndex: 260 }}
                onInteractOutside={(event) => {
                  if (
                    event.target instanceof Element &&
                    event.target.closest("[data-canvas-remix-trigger]")
                  ) {
                    event.preventDefault();
                  }
                }}
                className="max-h-[var(--radix-popover-content-available-height)] w-72 overflow-y-auto rounded-[12px] border-border/80 bg-popover/95 p-0 backdrop-blur-xl"
              >
                <SettingsPanel
                  embedded
                  align="left"
                  mediaMode={mediaMode}
                  onImageAspectRatioChange={handleImageAspectRatioChange}
                  onVideoAspectRatioChange={handleVideoAspectRatioChange}
                  imageSettingsProps={{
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
                    hasReferenceImages: refImages.length > 0,
                    gifSettings:
                      currentModel.supportsGif === true
                        ? {
                            enabled: animatedGif,
                            frameCount: gifFrameCount,
                            frameDurationMs: gifFrameDurationMs,
                            onEnabledChange: setAnimatedGif,
                            onFrameCountChange: setGifFrameCount,
                            onFrameDurationChange: setGifFrameDurationMs,
                          }
                        : undefined,
                    longImage: longImage
                      ? { ...longImage, referenceCount: refImages.length }
                      : undefined,
                    editableSvg,
                  }}
                  videoSettingsProps={{
                    currentVideoModel,
                    videoAspectRatio,
                    setVideoAspectRatio,
                    videoDuration,
                    setVideoDuration,
                    videoResolution,
                    setVideoResolution,
                    videoInputMode,
                    referenceCount: refImages.length,
                  }}
                />
              </PopoverContent>
            </Popover>
          )}
          {!isVideo &&
            editMode !== "inpaint" &&
            !isRemixMode &&
            currentModel.id === NANO_BANANA_3_MODEL_ID &&
            onEditableSvgChange && (
              <Nb3EditableLayersPill
                active={Boolean(editableSvg)}
                onToggle={() => onEditableSvgChange(!editableSvg)}
              />
            )}
          {editMode !== "inpaint" && !isRemixMode && <MoodboardPicker projectId={projectId} />}
        </div>

        <div className="flex items-center gap-2 max-md:w-full max-md:justify-between">
          {isInpainting && (
            <p className="text-xs text-muted-foreground">{t("actionBar.inpainting")}</p>
          )}
          {editMode !== "inpaint" && !isRemixMode && (
            <ModelSelect
              quoteMicroUsd={quoteMicroUsd}
              className="justify-between border-transparent bg-muted/70 max-md:max-w-[calc(100vw-200px)]"
              mediaMode={mediaMode}
              onMediaModeChange={setMediaMode}
              currentModel={currentModel}
              currentVideoModel={currentVideoModel}
              onModelChange={setCurrentModel}
              onVideoModelChange={setCurrentVideoModel}
            />
          )}

          {editMode === "inpaint" ? (
            <button
              type="button"
              onClick={handleInpaint}
              aria-busy={isInpainting}
              disabled={isInpainting || quoteUnavailable}
              className="flex h-8 items-center gap-1.5 rounded-full bg-accent/80 px-3 text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
            >
              {isInpainting ? <BerryOrbit /> : <ArrowRightIcon className="size-4" />}
              {billingEnabled && microUsd !== null && (
                <span className="text-xs tabular-nums">{costLabel(microUsd)}</span>
              )}
              <span className="text-sm font-medium">{t("actionBar.inpaint")}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={!prompt.trim() || dimsInvalid || quoteUnavailable}
              className="flex h-9 items-center overflow-hidden rounded-full bg-primary text-primary-foreground transition-all hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-transparent disabled:text-muted-foreground/50 disabled:ring-1 disabled:ring-border/60 disabled:ring-inset"
              title={quoteUnavailable ? t("actionBar.referenceQuoteUnavailable") : generateTitle}
            >
              <span className="flex items-center gap-1.5 px-4">
                <LightningIcon className="h-3.5 w-3.5 text-yellow-400" weight="fill" />
                {billingEnabled && (
                  <span className="text-xs font-medium tabular-nums">
                    {quoteUnavailable || microUsd === null ? "—" : costLabel(microUsd)}
                  </span>
                )}
                <span className="text-xs font-semibold">{t("actionBar.generate")}</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
