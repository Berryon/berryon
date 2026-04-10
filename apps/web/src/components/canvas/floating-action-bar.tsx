import { useGenerationHandlers } from "@/hooks/use-generation-handlers";
import { type MentionItem, useMentionItems } from "@/hooks/use-mention-items";
import type { SelectionScreenPosition, SelectionState } from "@/hooks/use-selection-state";
import { syncDraftPlaceholderAspectRatio } from "@/lib/placeholder-shape";
import type { ImageModel, MediaMode, VideoModelOption } from "@/stores/ai-store-constants";
import { useAIStore } from "@/stores/use-ai-store";
import {
  selectActiveGenerationCount,
  useGenerationTaskStore,
} from "@/stores/use-generation-task-store";
import { quoteImageCredits, quoteVideoCredits } from "@repo/shared";
import type { AspectRatio, ImageSize, VideoAspectRatio } from "@repo/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEditor } from "tldraw";
import { FloatingActionBarSurface } from "./floating-action-bar-surface";
import {
  type DerivedParams,
  deriveInitialParams,
  getFloatingActionBarPlaceholder,
} from "./floating-action-bar-utils";
import type { RefImage } from "./reference-image-row";

const POSITION_GAP = 16;

interface FloatingActionBarProps {
  /**
   * Current selection, owned by the parent (InFrontOfTheCanvas). Passing it
   * as a prop — rather than calling useSelectionState() inside this
   * component — guarantees the `useState` initializer below sees the *real*
   * selection on first mount, not the `{ type: "none" }` stub that
   * useSelectionState yields before its first effect fires. That distinction
   * matters because the parent wraps this component in
   * `<FloatingActionBar key={selectionKey} />`, so a new mount must derive
   * params from the concrete selection immediately or R4/R6 break.
   */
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
  // Generation lifecycle + inpaint + pick state still lives in useAIStore —
  // only the per-selection generation params move to local state below.
  const { editMode, enterPickRefImageModeForGeneration } = useAIStore();
  const generatingCount = useGenerationTaskStore(selectActiveGenerationCount);

  // All 8 generation params are now component-local state, initialized
  // once per mount from the current selection. The parent wraps this
  // component in <FloatingActionBar key={selectionKey} /> (Unit 4) so a
  // fresh selection produces a fresh instance with freshly-derived params.
  // Prior cross-selection pollution effects are gone — state is reset by
  // remount, not by useEffect.
  const [params, setParams] = useState<DerivedParams>(() => deriveInitialParams(selection));
  const {
    currentModel,
    currentVideoModel,
    mediaMode,
    aspectRatio,
    videoAspectRatio,
    imageSize,
    numberOfImages,
    videoDuration,
  } = params;

  // Typed local setters. Switching image models can leave the current
  // aspect/size/numberOfImages invalid for the new model; we clamp to the
  // model's first supported option rather than surface an illegal combo to
  // the backend. This mirrors the clamping logic in deriveInitialParams so
  // initial derivation and runtime switching agree.
  const setCurrentModel = useCallback((model: ImageModel) => {
    setParams((prev) => {
      const nextAspect = model.supportedAspectRatios.includes(prev.aspectRatio)
        ? prev.aspectRatio
        : (model.supportedAspectRatios[0] as AspectRatio);
      const nextSize = model.supportedSizes.includes(prev.imageSize)
        ? prev.imageSize
        : (model.supportedSizes[0] as ImageSize);
      const nextN = model.supportsN
        ? Math.max(1, Math.min(prev.numberOfImages, model.maxImages))
        : 1;
      return {
        ...prev,
        currentModel: model,
        aspectRatio: nextAspect,
        imageSize: nextSize,
        numberOfImages: nextN,
      };
    });
  }, []);

  const setCurrentVideoModel = useCallback((model: VideoModelOption) => {
    setParams((prev) => {
      const nextAspect = model.supportedAspectRatios.includes(prev.videoAspectRatio)
        ? prev.videoAspectRatio
        : (model.supportedAspectRatios[0] as VideoAspectRatio);
      const nextDuration = model.supportedDurations.includes(prev.videoDuration)
        ? prev.videoDuration
        : model.supportedDurations[0];
      return {
        ...prev,
        currentVideoModel: model,
        videoAspectRatio: nextAspect,
        videoDuration: nextDuration,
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
  const setVideoAspectRatio = useCallback((ratio: VideoAspectRatio) => {
    setParams((prev) => ({ ...prev, videoAspectRatio: ratio }));
  }, []);
  const setVideoDuration = useCallback((duration: number) => {
    setParams((prev) => ({ ...prev, videoDuration: duration }));
  }, []);

  const [prompt, setPrompt] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [manualRefImages, setManualRefImages] = useState<RefImage[]>([]);
  const settingsRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // Mention items from canvas (characters + named images)
  const mentionItems = useMentionItems();

  // Generation handlers (extracted hook)
  const {
    handleGenerate,
    handleInpaint,
    isVideo,
    isInpainting,
    editMode: currentEditMode,
  } = useGenerationHandlers({
    selection,
    prompt,
    setPrompt,
    manualRefImages,
    generationParams: params,
  });

  // Submit handler for the prompt editor (Enter key). Fire-and-forget — no
  // await, no local submission state. Clearing the prompt happens inside
  // handleGenerate/handleInpaint via setPrompt.
  const handleSubmit = useCallback(() => {
    if (currentEditMode === "inpaint") handleInpaint();
    else handleGenerate();
  }, [currentEditMode, handleInpaint, handleGenerate]);

  // When a character mention is selected, add its reference images
  const handleMentionSelect = useCallback((item: MentionItem) => {
    if (item.type === "character" && item.referenceUrls?.length) {
      setManualRefImages((prev) => {
        const newRefs: RefImage[] = [];
        for (const url of item.referenceUrls ?? []) {
          const refId = `mention-${item.id}-${url}`;
          if (!prev.some((r) => r.id === refId)) {
            newRefs.push({ id: refId, src: url, locked: false });
          }
        }
        return newRefs.length > 0 ? [...prev, ...newRefs] : prev;
      });
    }
  }, []);

  // Close settings on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setShowSettings(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // --- Build ref images list ---
  const buildRefImages = useCallback((): RefImage[] => {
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

  const handleRemoveRef = useCallback((id: string) => {
    setManualRefImages((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const handleUploadRef = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      setManualRefImages((prev) => [
        ...prev,
        {
          id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          src: url,
          locked: false,
        },
      ]);
    };
    input.click();
  }, []);

  const handlePickFromCanvas = useCallback(() => {
    enterPickRefImageModeForGeneration((pickedShapeId: string, src: string) => {
      setManualRefImages((prev) => {
        if (prev.some((r) => r.id === `canvas-${pickedShapeId}`)) return prev;
        return [...prev, { id: `canvas-${pickedShapeId}`, src, locked: false }];
      });
    });
  }, [enterPickRefImageModeForGeneration]);

  // --- Aspect ratio change handlers ---
  // Both handlers update local state AND nudge the selected placeholder
  // shape on canvas so the preview box resizes to match the new ratio.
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

  const isVisible =
    (selection.type === "single-image" ||
      selection.type === "multi-image" ||
      selection.type === "single-placeholder") &&
    !isDragging &&
    (editMode === "normal" || editMode === "inpaint");
  if (!isVisible || !screenPosition) return null;

  const top = screenPosition.bottomY + POSITION_GAP;

  const credits = isVideo
    ? quoteVideoCredits({
        modelId: currentVideoModel.id,
        duration: videoDuration,
      }).finalCredits
    : quoteImageCredits({
        modelId: currentModel.id,
        imageSize,
        numberOfImages,
      }).finalCredits;

  // Only show fields the user can actually change. Hide fixed values to avoid
  // confusing users (e.g. "2K" shown for seedream-4.5 which has only one size).
  const settingsSummary = isVideo
    ? currentVideoModel.supportedDurations.length > 1
      ? `${videoAspectRatio} \u00B7 ${videoDuration}s`
      : videoAspectRatio
    : `${
        currentModel.supportedSizes.length > 1 ? `${imageSize} \u00B7 ` : ""
      }${aspectRatio}${numberOfImages > 1 ? ` x${numberOfImages}` : ""}`;

  return (
    <div
      ref={barRef}
      className="pointer-events-auto fixed z-[200]"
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
        videoAspectRatio={videoAspectRatio}
        setVideoAspectRatio={setVideoAspectRatio}
        videoDuration={videoDuration}
        setVideoDuration={setVideoDuration}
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
        generatingCount={generatingCount}
        isVideo={isVideo}
        isInpainting={isInpainting}
        credits={credits}
        handleGenerate={handleGenerate}
        handleInpaint={handleInpaint}
        refImages={buildRefImages()}
        onRemoveRef={handleRemoveRef}
        onUploadRef={handleUploadRef}
        onPickFromCanvas={handlePickFromCanvas}
        mentionItems={mentionItems}
        onMentionSelect={handleMentionSelect}
      />
    </div>
  );
}
