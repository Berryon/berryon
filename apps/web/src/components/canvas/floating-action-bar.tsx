import { useGenerationHandlers } from "@/hooks/use-generation-handlers";
import { deriveMentionItemsFromRefs } from "@/hooks/use-mention-items";
import type { SelectionScreenPosition, SelectionState } from "@/hooks/use-selection-state";
import {
  clampVideoInputModeForModel,
  getVideoInputReferenceLimit,
  getVideoRequestResolution,
} from "@/lib/generation-params";
import { syncDraftPlaceholderAspectRatio } from "@/lib/placeholder-shape";
import type { ImageModel, MediaMode, VideoModelOption } from "@/stores/ai-store-constants";
import { useAIStore } from "@/stores/use-ai-store";
import { quoteImageCredits, quoteVideoCredits, validateGptImage2Dimensions } from "@repo/shared";
import type {
  AspectRatio,
  ImageQuality,
  ImageSize,
  VideoAspectRatio,
  VideoInputMode,
  VideoResolution,
} from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditor } from "tldraw";
import { syncSelectedImagePlaceholderDimensions } from "./floating-action-bar-dimensions";
import { FloatingActionBarSurface } from "./floating-action-bar-surface";
import {
  type DerivedParams,
  clampImageParamsForModel,
  clampVideoParamsForModel,
  deriveInitialParams,
  getFloatingActionBarPlaceholder,
} from "./floating-action-bar-utils";
import type { RefImage } from "./reference-image-row";
import { VideoEditBar } from "./video-edit-bar";

const POSITION_GAP = 16;
const MAX_IMAGE_REFERENCE_IMAGES = 5;

function orderRefImages(refs: RefImage[], orderIds: string[]): RefImage[] {
  const byId = new Map(refs.map((ref) => [ref.id, ref]));
  const ordered = orderIds.flatMap((id) => {
    const ref = byId.get(id);
    return ref ? [ref] : [];
  });
  const orderedIds = new Set(ordered.map((ref) => ref.id));
  return [...ordered, ...refs.filter((ref) => !orderedIds.has(ref.id))];
}

interface FloatingActionBarProps {
  selection: SelectionState;
  screenPosition: SelectionScreenPosition | null;
  isDragging: boolean;
}

export function FloatingActionBar({
  selection,
  screenPosition,
  isDragging,
}: FloatingActionBarProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const { editMode, enterPickRefImageModeForGeneration } = useAIStore();
  const restoredPrompt = useAIStore((s) => s.currentPrompt);
  const setRestoredPrompt = useAIStore((s) => s.setCurrentPrompt);
  const infoShapeId = useAIStore((s) => s.infoShapeId);

  // Params reset by remount because the parent keys this component by selection.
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
    width,
    height,
  } = params;
  const isVideo = mediaMode === "video";

  // Switching models can invalidate params; clamp through the shared policy.
  const setCurrentModel = useCallback((model: ImageModel) => {
    setParams((prev) => {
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
  }, []);

  const setCurrentVideoModel = useCallback((model: VideoModelOption) => {
    setParams((prev) => {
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
  }, []);

  const setMediaMode = useCallback((mode: MediaMode) => {
    setParams((prev) => ({ ...prev, mediaMode: mode }));
  }, []);
  const setAspectRatio = useCallback((ratio: AspectRatio) => {
    setParams((prev) => ({ ...prev, aspectRatio: ratio }));
  }, []);
  const setImageSize = useCallback((size: ImageSize) => {
    setParams((prev) => ({ ...prev, imageSize: size }));
  }, []);
  const setNumberOfImages = useCallback((num: number) => {
    setParams((prev) => ({ ...prev, numberOfImages: num }));
  }, []);
  const setQuality = useCallback((q: ImageQuality | undefined) => {
    setParams((prev) => ({ ...prev, quality: q }));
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
    setParams((prev) => ({
      ...prev,
      videoInputMode: clampVideoInputModeForModel(prev.currentVideoModel, mode),
    }));
  }, []);
  const setVideoDuration = useCallback((duration: number) => {
    setParams((prev) => ({ ...prev, videoDuration: duration }));
  }, []);
  const setVideoResolution = useCallback((resolution: VideoResolution) => {
    setParams((prev) => ({ ...prev, videoResolution: resolution }));
  }, []);

  const [prompt, setPrompt] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [manualRefImages, setManualRefImages] = useState<RefImage[]>([]);
  const [refImageOrderIds, setRefImageOrderIds] = useState<string[]>([]);
  const settingsRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const nextPrompt = restoredPrompt.trim();
    if (!nextPrompt) return;
    setPrompt((prev) => (prev.trim() ? prev : nextPrompt));
    setRestoredPrompt("");
  }, [restoredPrompt, setRestoredPrompt]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setShowSettings(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const refImages = useMemo<RefImage[]>(() => {
    const locked: RefImage[] = [];
    if (selection.type === "single-image") {
      locked.push({ id: selection.shapeId, src: selection.image.src, locked: true });
    } else if (selection.type === "multi-image") {
      for (const img of selection.images.slice(0, 5)) {
        locked.push({ id: img.id, src: img.src, locked: true });
      }
    }
    return [...locked, ...manualRefImages];
  }, [selection, manualRefImages]);

  const orderedRefImages = useMemo(
    () => orderRefImages(refImages, refImageOrderIds),
    [refImages, refImageOrderIds],
  );
  const referenceLimit = isVideo
    ? getVideoInputReferenceLimit(currentVideoModel, videoInputMode)
    : MAX_IMAGE_REFERENCE_IMAGES;
  const visibleRefImages = orderedRefImages.slice(0, referenceLimit);
  const mentionItems = useMemo(
    () => deriveMentionItemsFromRefs(visibleRefImages, t),
    [visibleRefImages, t],
  );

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
    videoRefImages: orderedRefImages,
    generationParams: params,
  });

  const handleSubmit = useCallback(() => {
    if (currentEditMode === "inpaint") handleInpaint();
    else void handleGenerate();
  }, [currentEditMode, handleInpaint, handleGenerate]);

  const handleRemoveRef = useCallback((id: string) => {
    setManualRefImages((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const placeRefInOrder = useCallback(
    (id: string, slotIndex?: number) => {
      const nextOrderIds = orderedRefImages.map((ref) => ref.id).filter((refId) => refId !== id);
      if (slotIndex === undefined) nextOrderIds.push(id);
      else nextOrderIds.splice(slotIndex, 0, id);
      setRefImageOrderIds(nextOrderIds);
    },
    [orderedRefImages],
  );

  const handleUploadRef = useCallback(
    (slotIndex?: number) => {
      const availableSlots = Math.max(0, referenceLimit - orderedRefImages.length);
      if (availableSlots <= 0) {
        toast.info(t("actionBar.videoEdit.referenceLimit", { count: referenceLimit }));
        return;
      }
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.multiple = slotIndex === undefined;
      input.onchange = (e) => {
        const files = Array.from((e.target as HTMLInputElement).files ?? []);
        const acceptedFiles = files.slice(0, slotIndex === undefined ? availableSlots : 1);
        if (files.length > acceptedFiles.length) {
          toast.info(t("actionBar.videoEdit.referenceLimit", { count: referenceLimit }));
        }
        const newRefs = acceptedFiles.map((file, index) => {
          const id = `upload-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;
          const url = URL.createObjectURL(file);
          return { id, src: url, file, locked: false, status: "local" } satisfies RefImage;
        });
        if (newRefs.length === 0) return;
        setManualRefImages((prev) => [...prev, ...newRefs]);
        if (slotIndex === undefined) {
          setRefImageOrderIds((prev) => [...prev, ...newRefs.map((ref) => ref.id)]);
        } else {
          placeRefInOrder(newRefs[0].id, slotIndex);
        }
      };
      input.click();
    },
    [orderedRefImages.length, placeRefInOrder, referenceLimit, t],
  );

  const handlePickFromCanvas = useCallback(
    (slotIndex?: number) => {
      enterPickRefImageModeForGeneration((pickedShapeId: string, src: string) => {
        const id = `canvas-${pickedShapeId}`;
        setManualRefImages((prev) => {
          if (prev.some((r) => r.id === id)) return prev;
          return [...prev, { id, src, locked: false }];
        });
        placeRefInOrder(id, slotIndex);
      });
    },
    [enterPickRefImageModeForGeneration, placeRefInOrder],
  );

  const handleSwapStartEndFrames = useCallback(() => {
    setRefImageOrderIds((prev) => {
      const orderedIds = orderRefImages(refImages, prev).map((ref) => ref.id);
      if (orderedIds.length < 2) return prev;
      return [orderedIds[1], orderedIds[0], ...orderedIds.slice(2)];
    });
  }, [refImages]);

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

  const isVisible =
    (selection.type === "single-image" ||
      selection.type === "multi-image" ||
      selection.type === "single-placeholder") &&
    !isDragging &&
    (editMode === "normal" || editMode === "inpaint");
  if (selectionIsUploading) return null;
  // Info view-mode owns the screen — hide the composer while it's open.
  if (infoShapeId) return null;
  if (selection.type === "single-video" && !isDragging && editMode === "normal" && screenPosition) {
    return <VideoEditBar selection={selection} screenPosition={screenPosition} />;
  }
  if (!isVisible || !screenPosition) return null;

  const top = screenPosition.bottomY + POSITION_GAP;

  const videoQuoteResolution = getVideoRequestResolution(currentVideoModel, videoResolution);
  const credits = isVideo
    ? quoteVideoCredits({
        modelId: currentVideoModel.id,
        duration: videoDuration,
        resolution: videoQuoteResolution,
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
    aspectRatio !== "auto" &&
    (!width || !height || validateGptImage2Dimensions(width, height) !== null);

  // Only show fields the user can actually change; hide fixed values.
  let settingsSummary: string;
  if (isVideo) {
    const videoParts: string[] = [videoAspectRatio];
    if (currentVideoModel.supportedDurations.length > 1) {
      videoParts.push(`${videoDuration}s`);
    }
    if (currentVideoModel.supportedResolutions && videoResolution) {
      videoParts.push(videoResolution);
    }
    settingsSummary = videoParts.join(" \u00B7 ");
  } else if (currentModel.supportsCustomDimensions) {
    settingsSummary =
      aspectRatio === "auto" ? t("settings.auto") : `${width ?? 1024}\u00D7${height ?? 1024}`;
    if (numberOfImages > 1) {
      settingsSummary += ` x${numberOfImages}`;
    }
  } else {
    const imageParts = [];
    if (currentModel.supportedSizes.length > 1) {
      imageParts.push(imageSize);
    }
    imageParts.push(aspectRatio);
    settingsSummary = imageParts.join(" \u00B7 ");
    if (numberOfImages > 1) {
      settingsSummary += ` x${numberOfImages}`;
    }
  }

  return (
    <div
      ref={barRef}
      className="pointer-events-auto fixed z-[50]"
      style={{
        left: screenPosition.centerX,
        top,
        transform: "translateX(-50%)",
        minWidth: 480,
        width: "min(620px, calc(100vw - 48px))",
      }}
      onWheel={(e) => {
        if (Math.abs(e.deltaX) > 0) e.preventDefault();
      }}
    >
      <FloatingActionBarSurface
        selection={selection}
        editMode={editMode}
        mediaMode={mediaMode}
        setMediaMode={setMediaMode}
        currentModel={currentModel}
        currentVideoModel={currentVideoModel}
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
        width={width}
        height={height}
        setDimensions={setDimensions}
        setWidth={setWidth}
        setHeight={setHeight}
        dimsInvalid={dimsInvalid}
        videoAspectRatio={videoAspectRatio}
        setVideoAspectRatio={setVideoAspectRatio}
        videoInputMode={videoInputMode}
        setVideoInputMode={setVideoInputMode}
        videoDuration={videoDuration}
        setVideoDuration={setVideoDuration}
        videoResolution={videoResolution}
        setVideoResolution={setVideoResolution}
        prompt={prompt}
        setPrompt={setPrompt}
        handleSubmit={handleSubmit}
        getPlaceholder={() => getFloatingActionBarPlaceholder(selection, editMode, isVideo, t)}
        settingsSummary={settingsSummary}
        showSettings={showSettings}
        setShowSettings={setShowSettings}
        settingsRef={settingsRef}
        handleImageAspectRatioChange={handleImageAspectRatioChange}
        handleVideoAspectRatioChange={handleVideoAspectRatioChange}
        isVideo={isVideo}
        isInpainting={isInpainting}
        credits={credits}
        handleGenerate={handleGenerate}
        handleInpaint={handleInpaint}
        refImages={visibleRefImages}
        maxReferenceImages={referenceLimit}
        onSwapStartEndFrames={handleSwapStartEndFrames}
        onRemoveRef={handleRemoveRef}
        onUploadRef={handleUploadRef}
        onPickFromCanvas={handlePickFromCanvas}
        mentionItems={mentionItems}
      />
    </div>
  );
}
