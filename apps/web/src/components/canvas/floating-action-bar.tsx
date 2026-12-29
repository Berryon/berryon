import type {
  AspectRatio,
  ImageQuality,
  ImageSize,
  MidjourneyOptions,
  VideoAspectRatio,
  VideoInputMode,
  VideoResolution,
} from "@repo/shared";
import { MUSE_VIDEO_2_MODEL_ID, quoteNanoBanana3InpaintMicroUsd } from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type TLImageShape, type TLShapeId, useEditor } from "tldraw";
import { env } from "@/env";
import { useGenerationHandlers } from "@/hooks/use-generation-handlers";
import { deriveMentionItemsFromRefs } from "@/hooks/use-mention-items";
import { useMoodboardDetail } from "@/hooks/use-moodboards";
import type { SelectionScreenPosition, SelectionState } from "@/hooks/use-selection-state";
import { useBillingEnabled } from "@/lib/billing-display";
import { getDockedPanelCover } from "@/lib/canvas-reveal";
import {
  clampGifFrameCount,
  clampGifFrameDurationMs,
  clampImageParamsForModel as clampImageParams,
  clampVideoInputModeForModel,
  type GenerationParams,
  getCustomDimensionError,
  getGenerationSettingsSummary,
  getGifFrameBudgetError,
  getVideoInputReferenceLimit,
} from "@/lib/generation-params";
import { syncDraftPlaceholderAspectRatio } from "@/lib/placeholder-shape";
import { usePricingTariffVersion } from "@/lib/pricing-tariffs-client";
import { isVideoModelIdAvailable, resolveVideoModelConfig } from "@/lib/video-model-catalog";
import type { ImageModel, MediaMode, VideoModelOption } from "@/stores/ai-store-constants";
import { useAIStore } from "@/stores/use-ai-store";
import { useMoodboardStore } from "@/stores/use-moodboard-store";
import { canvasImageQuote, canvasOptionQuote, canvasVideoQuote } from "./canvas-generation-quote";
import {
  createCanvasQuickEditParams,
  createCanvasRemixParams,
  createCanvasRemixReferenceImages,
  getCanvasImageRequestContext,
  getCanvasQuickEditPrompt,
  getCanvasRemixPromptFocusKey,
} from "./canvas-remix";
import { syncSelectedImagePlaceholderDimensions } from "./floating-action-bar-dimensions";
import { FloatingActionBarSurface } from "./floating-action-bar-surface";
import {
  clampVideoParamsForModel,
  type DerivedParams,
  deriveInitialParams,
  getFloatingActionBarPlaceholder,
  shouldShowFloatingActionBar,
  shouldShowVideoEditBar,
} from "./floating-action-bar-utils";
import { getFloatingBarPlacement } from "./floating-bar-position";
import { getReferenceImageQuoteUrls } from "./reference-image-resolver";
import { resolveShapeNaturalDimensions } from "./studio-mask-utils";
import type { CanvasRemixSession } from "./use-canvas-remix-session";
import { useFloatingActionBarReferences } from "./use-floating-action-bar-references";
import { VideoEditBar } from "./video-edit-bar";

const POSITION_GAP = 16;
const MAX_IMAGE_REFERENCE_IMAGES = 5;

interface FloatingActionBarProps {
  selection: SelectionState;
  screenPosition: SelectionScreenPosition | null;
  isDragging: boolean;
  remixSession: CanvasRemixSession;
  videoEditShapeId: string | null;
  onExitVideoEdit: () => void;
}

interface FloatingActionBarSnapshot {
  prompt: string;
  params: DerivedParams;
  showSettings: boolean;
}

export function FloatingActionBar({
  selection,
  screenPosition,
  isDragging,
  remixSession,
  videoEditShapeId,
  onExitVideoEdit,
}: FloatingActionBarProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const billingEnabled = useBillingEnabled();
  const tariffVersion = usePricingTariffVersion();
  const editMode = useAIStore((s) => s.editMode);
  const inpaintTarget = useAIStore((s) => s.inpaintTarget);
  const restoredPrompt = useAIStore((s) => s.currentPrompt);
  const setRestoredPrompt = useAIStore((s) => s.setCurrentPrompt);
  const infoShapeId = useAIStore((s) => s.infoShapeId);
  const projectId = useAIStore((s) => s.projectId);
  const activeMoodboardId = useMoodboardStore((s) =>
    projectId ? (s.activeByProject[projectId] ?? null) : null,
  );

  const [params, setParams] = useState<DerivedParams>(() => deriveInitialParams(selection));
  const {
    currentModel,
    currentVideoModel,
    mediaMode,
    aspectRatio,
    videoAspectRatio,
    imageSize,
    numberOfImages,
    videoInputMode,
    videoDuration,
    videoResolution,
    quality,
    background,
    width,
    height,
    midjourneyOptions,
    animatedGif,
    gifFrameCount,
    gifFrameDurationMs,
    longImageSkill,
    longImageLength,
    webpageSingleRole,
    editableSvg = false,
  } = params;
  const isVideo = mediaMode === "video";
  const videoModelAvailable = isVideoModelIdAvailable(currentVideoModel.id);
  const activeVideoModel = videoModelAvailable
    ? (resolveVideoModelConfig(currentVideoModel.id) ?? currentVideoModel)
    : currentVideoModel;
  const activeVideoInputMode = videoModelAvailable
    ? clampVideoInputModeForModel(activeVideoModel, videoInputMode)
    : videoInputMode;
  const isRemixMode = remixSession.status === "active" && remixSession.draft !== null;
  const activeRemixDraft = isRemixMode ? remixSession.draft : null;
  const quickEditMode = isRemixMode ? null : remixSession.quickEditMode;
  const isQuickEditMode = quickEditMode !== null;
  const isVisible = shouldShowFloatingActionBar(
    selection,
    isDragging,
    editMode,
    isRemixMode || isQuickEditMode,
  );
  const quoteMoodboardId =
    billingEnabled && isVisible && editMode !== "inpaint" && !isVideo && !isRemixMode
      ? activeMoodboardId
      : null;
  const quoteMoodboard = useMoodboardDetail(quoteMoodboardId);
  const moodboardPending =
    Boolean(quoteMoodboardId) && (!quoteMoodboard.isSuccess || quoteMoodboard.isFetching);

  const hasReferenceImagesRef = useRef(false);

  // Switching models can invalidate params; clamp through the shared policy.
  const setCurrentModel = useCallback((model: ImageModel) => {
    setParams((prev) => {
      const clamped = clampImageParams(model, {
        ...prev,
        hasReferenceImages: hasReferenceImagesRef.current,
      });
      return { ...prev, currentModel: model, ...clamped };
    });
  }, []);

  const setAnimatedGif = useCallback((enabled: boolean) => {
    setParams((prev) => {
      const clamped = clampImageParams(prev.currentModel, {
        aspectRatio: prev.aspectRatio,
        imageSize: prev.imageSize,
        numberOfImages: prev.numberOfImages,
        quality: prev.quality,
        background: prev.background,
        width: prev.width,
        height: prev.height,
        midjourneyOptions: prev.midjourneyOptions,
        animatedGif: enabled,
        gifFrameCount: prev.gifFrameCount,
        gifFrameDurationMs: prev.gifFrameDurationMs,
        hasReferenceImages: hasReferenceImagesRef.current,
        longImageSkill: prev.longImageSkill,
        longImageLength: prev.longImageLength,
        webpageSingleRole: prev.webpageSingleRole,
      });
      return { ...prev, ...clamped };
    });
  }, []);

  const setGifFrameCount = useCallback((count: number) => {
    setParams((prev) => {
      const clamped = clampImageParams(prev.currentModel, {
        aspectRatio: prev.aspectRatio,
        imageSize: prev.imageSize,
        numberOfImages: prev.numberOfImages,
        quality: prev.quality,
        background: prev.background,
        width: prev.width,
        height: prev.height,
        midjourneyOptions: prev.midjourneyOptions,
        animatedGif: prev.animatedGif,
        gifFrameCount: clampGifFrameCount(count),
        gifFrameDurationMs: prev.gifFrameDurationMs,
        hasReferenceImages: hasReferenceImagesRef.current,
        longImageSkill: prev.longImageSkill,
        longImageLength: prev.longImageLength,
        webpageSingleRole: prev.webpageSingleRole,
      });
      return { ...prev, ...clamped };
    });
  }, []);

  const setGifFrameDurationMs = useCallback((durationMs: number) => {
    setParams((prev) => ({ ...prev, gifFrameDurationMs: clampGifFrameDurationMs(durationMs) }));
  }, []);

  useEffect(() => {
    void tariffVersion;
    void currentVideoModel.id;
    setParams((prev) => {
      if (!isVideoModelIdAvailable(prev.currentVideoModel.id)) return prev;
      const fresh = resolveVideoModelConfig(prev.currentVideoModel.id);
      if (!fresh) return prev;
      const clamped = clampVideoParamsForModel(fresh, {
        referenceCount: Number(hasReferenceImagesRef.current),
        videoAspectRatio: prev.videoAspectRatio,
        videoInputMode: prev.videoInputMode,
        videoDuration: prev.videoDuration,
        videoResolution: prev.videoResolution,
      });
      if (
        prev.currentVideoModel === fresh &&
        prev.videoAspectRatio === clamped.videoAspectRatio &&
        prev.videoInputMode === clamped.videoInputMode &&
        prev.videoDuration === clamped.videoDuration &&
        prev.videoResolution === clamped.videoResolution
      )
        return prev;
      return { ...prev, currentVideoModel: fresh, ...clamped };
    });
  }, [tariffVersion, currentVideoModel.id]);

  const setCurrentVideoModel = useCallback((model: VideoModelOption) => {
    const freshModel = isVideoModelIdAvailable(model.id)
      ? (resolveVideoModelConfig(model.id) ?? model)
      : model;
    setParams((prev) => {
      const clamped = clampVideoParamsForModel(freshModel, {
        referenceCount: Number(hasReferenceImagesRef.current),
        videoAspectRatio: prev.videoAspectRatio,
        videoInputMode: prev.videoInputMode,
        videoDuration: prev.videoDuration,
        videoResolution: prev.videoResolution,
      });
      return {
        ...prev,
        currentVideoModel: freshModel,
        ...clamped,
      };
    });
  }, []);

  const setMediaMode = useCallback((mode: MediaMode) => {
    setParams((prev) => ({ ...prev, mediaMode: mode }));
  }, []);
  const setAspectRatio = useCallback((ratio: AspectRatio) => {
    setParams((prev) => ({ ...prev, aspectRatio: ratio }));
  }, []);
  const setImageSize = useCallback((size: ImageSize) => {
    setParams((prev) => {
      const clamped = clampImageParams(prev.currentModel, {
        aspectRatio: prev.aspectRatio,
        imageSize: size,
        numberOfImages: prev.numberOfImages,
        quality: prev.quality,
        background: prev.background,
        width: prev.width,
        height: prev.height,
        midjourneyOptions: prev.midjourneyOptions,
        animatedGif: prev.animatedGif,
        gifFrameCount: prev.gifFrameCount,
        gifFrameDurationMs: prev.gifFrameDurationMs,
        hasReferenceImages: hasReferenceImagesRef.current,
        longImageSkill: prev.longImageSkill,
        longImageLength: prev.longImageLength,
        webpageSingleRole: prev.webpageSingleRole,
      });
      return { ...prev, imageSize: clamped.imageSize, numberOfImages: clamped.numberOfImages };
    });
  }, []);
  const setBackground = useCallback((nextBackground: GenerationParams["background"]) => {
    setParams((prev) => ({ ...prev, background: nextBackground }));
  }, []);
  const setEditableSvg = useCallback((enabled: boolean) => {
    setParams((prev) => ({
      ...prev,
      ...clampImageParams(prev.currentModel, {
        aspectRatio: prev.aspectRatio,
        imageSize: prev.imageSize,
        numberOfImages: enabled ? 1 : prev.numberOfImages,
        quality: prev.quality,
        background: enabled ? "auto" : prev.background,
        width: prev.width,
        height: prev.height,
        midjourneyOptions: prev.midjourneyOptions,
        animatedGif: enabled ? false : prev.animatedGif,
        gifFrameCount: prev.gifFrameCount,
        gifFrameDurationMs: prev.gifFrameDurationMs,
        hasReferenceImages: hasReferenceImagesRef.current,
        longImageSkill: prev.longImageSkill,
        longImageLength: prev.longImageLength,
        webpageSingleRole: prev.webpageSingleRole,
        editableSvg: enabled,
      }),
    }));
  }, []);
  const setLongImageSkill = useCallback((skill: GenerationParams["longImageSkill"]) => {
    setParams((prev) => ({ ...prev, longImageSkill: skill }));
  }, []);
  const setLongImageLength = useCallback((length: GenerationParams["longImageLength"]) => {
    setParams((prev) => ({ ...prev, longImageLength: length }));
  }, []);
  const setWebpageSingleRole = useCallback((role: GenerationParams["webpageSingleRole"]) => {
    setParams((prev) => ({ ...prev, webpageSingleRole: role }));
  }, []);
  const setNumberOfImages = useCallback((num: number) => {
    setParams((prev) => ({ ...prev, numberOfImages: num }));
  }, []);
  const setQuality = useCallback((q: ImageQuality | undefined) => {
    setParams((prev) => ({ ...prev, quality: q }));
  }, []);
  const setMidjourneyOptions = useCallback((options: MidjourneyOptions) => {
    setParams((prev) => ({ ...prev, midjourneyOptions: options }));
  }, []);
  const setDimensions = useCallback(
    (w: number | undefined, h: number | undefined) => {
      if (w && h) {
        syncSelectedImagePlaceholderDimensions(editor, selection, w, h);
      }
      setParams((prev) => ({ ...prev, width: w, height: h }));
    },
    [editor, selection],
  );
  const setWidth = useCallback(
    (w: number) => {
      setParams((prev) => {
        // Mirror handleImageAspectRatioChange: live-resize a selected empty
        // placeholder so the preview box follows the new dimensions.
        const h = prev.height ?? 1024;
        syncSelectedImagePlaceholderDimensions(editor, selection, w, h);
        return { ...prev, width: w };
      });
    },
    [editor, selection],
  );
  const setHeight = useCallback(
    (h: number) => {
      setParams((prev) => {
        const w = prev.width ?? 1024;
        syncSelectedImagePlaceholderDimensions(editor, selection, w, h);
        return { ...prev, height: h };
      });
    },
    [editor, selection],
  );
  const setVideoAspectRatio = useCallback((ratio: VideoAspectRatio) => {
    setParams((prev) => ({ ...prev, videoAspectRatio: ratio }));
  }, []);
  const setVideoInputMode = useCallback((mode: VideoInputMode) => {
    setParams((prev) => {
      const model = isVideoModelIdAvailable(prev.currentVideoModel.id)
        ? (resolveVideoModelConfig(prev.currentVideoModel.id) ?? prev.currentVideoModel)
        : prev.currentVideoModel;
      return {
        ...prev,
        videoInputMode: clampVideoInputModeForModel(model, mode),
      };
    });
  }, []);
  const setVideoDuration = useCallback((duration: number) => {
    setParams((prev) => ({ ...prev, videoDuration: duration }));
  }, []);
  const setVideoResolution = useCallback((resolution: VideoResolution) => {
    setParams((prev) => ({ ...prev, videoResolution: resolution }));
  }, []);

  const [prompt, setPrompt] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const normalStateRef = useRef<FloatingActionBarSnapshot | null>(null);
  const wasRemixModeRef = useRef(false);
  const hydratedQuickEditKeyRef = useRef(0);
  const quickEditDraftRef = useRef(remixSession.draft);
  quickEditDraftRef.current = remixSession.draft;
  const promptRef = useRef(prompt);
  promptRef.current = prompt;

  // Quick edit / Motion: switch media mode, hydrate a task recipe when the image has one, and
  // refocus the prompt. The selected image is already attached by the selection reference row.
  const quickEditRequestKey = remixSession.quickEditRequestKey;
  useEffect(() => {
    if (!quickEditMode || quickEditRequestKey === hydratedQuickEditKeyRef.current) return;
    hydratedQuickEditKeyRef.current = quickEditRequestKey;
    const draft = quickEditDraftRef.current;
    setParams((current) => createCanvasQuickEditParams(current, quickEditMode, draft));
    setPrompt(getCanvasQuickEditPrompt(promptRef.current, quickEditMode, draft));
    setShowSettings(false);
  }, [quickEditMode, quickEditRequestKey]);

  useEffect(() => {
    if (!isVisible) return;
    const nextPrompt = restoredPrompt.trim();
    if (!nextPrompt) return;
    setPrompt((prev) => (prev.trim() ? prev : nextPrompt));
    setRestoredPrompt("");
  }, [isVisible, restoredPrompt, setRestoredPrompt]);

  const inheritedRefImages = useMemo(
    () => (remixSession.draft ? createCanvasRemixReferenceImages(remixSession.draft) : []),
    [remixSession.draft],
  );
  let referenceLimit = currentModel.longImage
    ? longImageSkill === "webpage"
      ? 2
      : 3
    : (currentModel.maxReferenceImages ?? MAX_IMAGE_REFERENCE_IMAGES);
  if (isRemixMode) {
    referenceLimit = inheritedRefImages.length;
  } else if (isVideo) {
    referenceLimit = getVideoInputReferenceLimit(activeVideoModel, activeVideoInputMode);
  }
  const {
    manualRefImages,
    orderedRefImages,
    visibleRefImages,
    handleRemoveRef,
    handleUploadRef,
    handlePickFromCanvas,
    handleSwapStartEndFrames,
    handleReorderRefs,
  } = useFloatingActionBarReferences({
    selection,
    projectId,
    referenceLimit,
    selectionLimit:
      isVideo &&
      activeVideoModel.id === MUSE_VIDEO_2_MODEL_ID &&
      activeVideoInputMode === "reference"
        ? referenceLimit
        : undefined,
    klingLongImage: currentModel.longImage === true,
    referenceOverride: isRemixMode ? inheritedRefImages : null,
  });
  const displayedRefImages = isVideo ? visibleRefImages : orderedRefImages;
  hasReferenceImagesRef.current = displayedRefImages.length > 0;
  const effectiveVideoParams = videoModelAvailable
    ? clampVideoParamsForModel(activeVideoModel, {
        referenceCount: displayedRefImages.length,
        videoAspectRatio,
        videoInputMode,
        videoDuration,
        videoResolution,
      })
    : { videoAspectRatio, videoInputMode, videoDuration, videoResolution };
  const activeVideoAspectRatio = effectiveVideoParams.videoAspectRatio;
  const activeVideoDuration = effectiveVideoParams.videoDuration;
  const activeVideoResolution = effectiveVideoParams.videoResolution;
  const effectiveParams: DerivedParams = {
    ...params,
    currentVideoModel: activeVideoModel,
    videoAspectRatio: activeVideoAspectRatio,
    videoInputMode: activeVideoInputMode,
    videoDuration: activeVideoDuration,
    videoResolution: activeVideoResolution,
  };

  // GIF output is text-to-image only; adding references switches back to stills.
  useEffect(() => {
    if (!hasReferenceImagesRef.current) return;
    setParams((prev) =>
      prev.animatedGif
        ? {
            ...prev,
            ...clampImageParams(prev.currentModel, {
              aspectRatio: prev.aspectRatio,
              imageSize: prev.imageSize,
              numberOfImages: prev.numberOfImages,
              quality: prev.quality,
              width: prev.width,
              height: prev.height,
              midjourneyOptions: prev.midjourneyOptions,
              animatedGif: false,
              gifFrameCount: prev.gifFrameCount,
              gifFrameDurationMs: prev.gifFrameDurationMs,
              hasReferenceImages: true,
            }),
          }
        : prev,
    );
  }, []);

  useEffect(() => {
    const enteringRemix = isRemixMode && !wasRemixModeRef.current;
    const exitingRemix = !isRemixMode && wasRemixModeRef.current;

    if (enteringRemix && remixSession.draft) {
      const draft = remixSession.draft;
      normalStateRef.current = {
        prompt,
        params: { ...params },
        showSettings,
      };
      setPrompt(draft.prompt);
      setParams((current) => createCanvasRemixParams(current, draft));
      setShowSettings(false);
    } else if (exitingRemix && normalStateRef.current) {
      const normalState = normalStateRef.current;
      setPrompt(normalState.prompt);
      setParams(normalState.params);
      setShowSettings(normalState.showSettings);
      normalStateRef.current = null;
    }

    wasRemixModeRef.current = isRemixMode;
  }, [isRemixMode, params, prompt, remixSession.draft, showSettings]);
  const mentionItems = useMemo(
    () => deriveMentionItemsFromRefs(displayedRefImages, t),
    [displayedRefImages, t],
  );

  const referenceImages =
    billingEnabled && isVisible && editMode !== "inpaint" && !isVideo
      ? getCanvasImageRequestContext({
          selection,
          manualReferenceImages: getReferenceImageQuoteUrls(manualRefImages),
          orderedReferenceImages: getReferenceImageQuoteUrls(orderedRefImages),
          activeMoodboardId,
          remixDraft: activeRemixDraft,
        }).referenceImages
      : [];
  const moodboardImages = quoteMoodboard.data?.items.map((item) => item.image.url);
  let microUsd: number | null = null;
  if (billingEnabled && isVisible) {
    if (editMode === "inpaint") {
      const shape =
        inpaintTarget && editor.getShape<TLImageShape>(inpaintTarget.shapeId as TLShapeId);
      if (shape?.type === "image") {
        const { width, height } = resolveShapeNaturalDimensions(editor, shape);
        microUsd = quoteNanoBanana3InpaintMicroUsd({
          inputWidth: width,
          inputHeight: height,
        }).microUsd;
      }
    } else if (isVideo) {
      if (videoModelAvailable) {
        const videoQuoteRefCount =
          activeVideoInputMode === "start-end" && visibleRefImages.length < 2
            ? 0
            : visibleRefImages.length;
        microUsd = canvasVideoQuote(activeVideoModel, effectiveParams, videoQuoteRefCount);
      }
    } else if (!moodboardPending || currentModel.longImage) {
      microUsd = canvasImageQuote(currentModel, params, referenceImages, moodboardImages);
    }
  }
  const quoteUnavailable =
    (billingEnabled && microUsd === null) || (isVideo && !videoModelAvailable);

  const {
    handleGenerate,
    handleInpaint,
    isInpainting,
    editMode: currentEditMode,
  } = useGenerationHandlers({
    selection,
    prompt,
    setPrompt,
    manualRefImages,
    orderedRefImages,
    generationParams: effectiveParams,
    approvedMicroUsd: microUsd ?? undefined,
    activeMoodboardId,
    remixDraft: isRemixMode ? remixSession.draft : null,
  });

  const handleSubmit = useCallback(() => {
    if (quoteUnavailable) return;
    if (currentEditMode === "inpaint") handleInpaint();
    else void handleGenerate();
  }, [currentEditMode, handleInpaint, handleGenerate, quoteUnavailable]);

  // Keep selected placeholder previews in sync with aspect changes.
  const handleImageAspectRatioChange = useCallback(
    (nextAspectRatio: AspectRatio) => {
      setAspectRatio(nextAspectRatio);
      if (selection.type !== "single-placeholder" || selection.mediaType !== "image") return;
      syncDraftPlaceholderAspectRatio(editor, selection.shapeId, {
        aspectRatio: nextAspectRatio,
        mediaType: "image",
      });
    },
    [editor, selection, setAspectRatio],
  );

  const handleVideoAspectRatioChange = useCallback(
    (nextAspectRatio: VideoAspectRatio) => {
      setVideoAspectRatio(nextAspectRatio);
      if (selection.type !== "single-placeholder" || selection.mediaType !== "video") return;
      syncDraftPlaceholderAspectRatio(editor, selection.shapeId, {
        aspectRatio: nextAspectRatio,
        mediaType: "video",
      });
    },
    [editor, selection, setVideoAspectRatio],
  );

  const selectionIsUploading = (() => {
    if (selection.type === "single-placeholder") {
      return selection.meta?.source === "uploading";
    }
    if (selection.type === "single-image") {
      return selection.image.meta?.source === "uploading";
    }
    if (selection.type === "multi-image") {
      return selection.images.some((img) => img.meta?.source === "uploading");
    }
    if (selection.type === "single-video") {
      return selection.video.meta?.source === "uploading";
    }
    return false;
  })();

  if (selectionIsUploading) return null;
  // Info view-mode owns the screen — hide the composer while it's open.
  if (infoShapeId) return null;
  if (
    shouldShowVideoEditBar(selection, isDragging, editMode, videoEditShapeId) &&
    selection.type === "single-video" &&
    screenPosition
  ) {
    return (
      <VideoEditBar
        selection={selection}
        screenPosition={screenPosition}
        onClose={onExitVideoEdit}
      />
    );
  }
  if (!isVisible || !screenPosition || (editMode !== "normal" && editMode !== "inpaint"))
    return null;

  const top = screenPosition.bottomY + POSITION_GAP;

  const gifFrameBudgetError =
    !isVideo && animatedGif
      ? getGifFrameBudgetError({ aspectRatio, frameCount: gifFrameCount, height, width })
      : null;
  const customDimensionError = getCustomDimensionError({ animatedGif, height, width });
  const dimsInvalid =
    (currentModel.supportsCustomDimensions === true &&
      aspectRatio !== "auto" &&
      customDimensionError !== null) ||
    Boolean(gifFrameBudgetError);

  let settingsSummary = getGenerationSettingsSummary(effectiveParams);
  if (!isVideo && currentModel.longImage) {
    const modeLabel = t(
      longImageSkill === "webpage" ? "settings.longImage.webpage" : "settings.longImage.ecommerce",
    );
    const lengthLabel =
      longImageSkill === "ecommerce"
        ? ` · ${t(`settings.longImage.lengthOption.${longImageLength}`)}`
        : "";
    settingsSummary = `${modeLabel}${lengthLabel} · ${imageSize}`;
  } else if (
    !isVideo &&
    currentModel.preservesReferenceDimensions &&
    displayedRefImages.length > 0
  ) {
    settingsSummary = t("settings.referenceDimensionsSummary");
  }

  return (
    <div
      ref={barRef}
      data-canvas-composer
      className="pointer-events-auto fixed z-50 max-md:top-auto! max-md:bottom-36"
      style={{
        ...getFloatingBarPlacement(
          screenPosition.centerX,
          typeof window === "undefined" ? undefined : window.innerWidth,
          env.VITE_SELF_HOST_MODE ? getDockedPanelCover() : { left: 0, right: 0 },
        ),
        top,
        transform: "translateX(-50%)",
      }}
      onWheel={(e) => {
        if (Math.abs(e.deltaX) > 0) e.preventDefault();
      }}
    >
      <FloatingActionBarSurface
        projectId={projectId}
        selection={selection}
        editMode={editMode}
        mediaMode={mediaMode}
        setMediaMode={setMediaMode}
        currentModel={currentModel}
        currentVideoModel={activeVideoModel}
        setCurrentModel={setCurrentModel}
        setCurrentVideoModel={setCurrentVideoModel}
        aspectRatio={aspectRatio}
        setAspectRatio={setAspectRatio}
        imageSize={imageSize}
        setImageSize={setImageSize}
        numberOfImages={numberOfImages}
        setNumberOfImages={setNumberOfImages}
        quality={quality}
        setQuality={setQuality}
        background={background}
        setBackground={setBackground}
        width={width}
        height={height}
        setDimensions={setDimensions}
        setWidth={setWidth}
        setHeight={setHeight}
        midjourneyOptions={midjourneyOptions}
        setMidjourneyOptions={setMidjourneyOptions}
        animatedGif={animatedGif}
        setAnimatedGif={setAnimatedGif}
        gifFrameCount={gifFrameCount}
        setGifFrameCount={setGifFrameCount}
        gifFrameDurationMs={gifFrameDurationMs}
        setGifFrameDurationMs={setGifFrameDurationMs}
        dimsInvalid={dimsInvalid}
        videoAspectRatio={activeVideoAspectRatio}
        setVideoAspectRatio={setVideoAspectRatio}
        videoInputMode={activeVideoInputMode}
        setVideoInputMode={setVideoInputMode}
        videoDuration={activeVideoDuration}
        setVideoDuration={setVideoDuration}
        videoResolution={activeVideoResolution}
        setVideoResolution={setVideoResolution}
        prompt={prompt}
        setPrompt={setPrompt}
        handleSubmit={handleSubmit}
        getPlaceholder={() =>
          !isVideo &&
          currentEditMode !== "inpaint" &&
          editableSvg &&
          currentModel.id === "nano-banana-3"
            ? t("settings.outputModePlaceholder")
            : getFloatingActionBarPlaceholder(selection, editMode, isVideo, t)
        }
        editableSvg={editableSvg}
        onEditableSvgChange={setEditableSvg}
        settingsSummary={settingsSummary}
        showSettings={showSettings}
        setShowSettings={setShowSettings}
        handleImageAspectRatioChange={handleImageAspectRatioChange}
        handleVideoAspectRatioChange={handleVideoAspectRatioChange}
        isVideo={isVideo}
        isInpainting={isInpainting}
        microUsd={microUsd}
        quoteMicroUsd={(option) => {
          if (option.id === (isVideo ? activeVideoModel.id : currentModel.id)) return microUsd;
          if (moodboardPending) return null;
          return canvasOptionQuote(
            option,
            { ...effectiveParams, hasReferenceImages: displayedRefImages.length > 0 },
            isVideo ? getReferenceImageQuoteUrls(orderedRefImages) : referenceImages,
            moodboardImages,
          );
        }}
        quoteUnavailable={quoteUnavailable}
        handleGenerate={() => {
          if (!quoteUnavailable) void handleGenerate();
        }}
        handleInpaint={handleInpaint}
        longImage={
          currentModel.longImage
            ? {
                skill: longImageSkill,
                setSkill: setLongImageSkill,
                length: longImageLength,
                setLength: setLongImageLength,
                singleRole: webpageSingleRole,
                setSingleRole: setWebpageSingleRole,
              }
            : undefined
        }
        refImages={displayedRefImages}
        maxReferenceImages={referenceLimit}
        onSwapStartEndFrames={handleSwapStartEndFrames}
        onReorderRefs={handleReorderRefs}
        onRemoveRef={handleRemoveRef}
        onUploadRef={handleUploadRef}
        onPickFromCanvas={handlePickFromCanvas}
        mentionItems={mentionItems}
        isRemixMode={isRemixMode}
        remixReferenceCount={inheritedRefImages.length}
        onExitRemix={remixSession.exit}
        quickEditMode={quickEditMode}
        onExitQuickEdit={remixSession.exit}
        promptFocusRequestKey={
          selection.type === "single-placeholder" && selection.meta?.source === "draft"
            ? selection.shapeId
            : isQuickEditMode
              ? `quick-edit:${quickEditRequestKey}`
              : getCanvasRemixPromptFocusKey(isRemixMode, remixSession.focusRequestKey)
        }
      />
    </div>
  );
}
