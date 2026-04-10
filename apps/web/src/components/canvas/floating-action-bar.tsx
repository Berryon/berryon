import { useGenerationHandlers } from "@/hooks/use-generation-handlers";
import { type MentionItem, useMentionItems } from "@/hooks/use-mention-items";
import { useSelectionState } from "@/hooks/use-selection-state";
import { syncDraftPlaceholderAspectRatio } from "@/lib/placeholder-shape";
import { useAIStore } from "@/stores/use-ai-store";
import {
  selectActiveGenerationCount,
  useGenerationTaskStore,
} from "@/stores/use-generation-task-store";
import { getImageModelConfig, quoteImageCredits, quoteVideoCredits } from "@repo/shared";
import type { AIModel, AspectRatio, ImageSize } from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEditor } from "tldraw";
import { FloatingActionBarSurface } from "./floating-action-bar-surface";
import {
  getFloatingActionBarPlaceholder,
  getSelectionKey,
} from "./floating-action-bar-utils";
import type { RefImage } from "./reference-image-row";

const POSITION_GAP = 16;

export function FloatingActionBar() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const { selection, screenPosition, isDragging } = useSelectionState();
  const selectionKey = useMemo(() => getSelectionKey(selection), [selection]);
  const {
    currentModel,
    currentVideoModel,
    aspectRatio,
    videoAspectRatio,
    numberOfImages,
    editMode,
    mediaMode,
    setMediaMode,
    videoDuration,
    imageSize,
    setCurrentModel,
    setAspectRatio,
    setImageSize,
    setVideoAspectRatio,
    enterPickRefImageModeForGeneration,
  } = useAIStore();
  const generatingCount = useGenerationTaskStore(selectActiveGenerationCount);

  const [prompt, setPrompt] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [manualRefImages, setManualRefImages] = useState<RefImage[]>([]);
  const settingsRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // Mention items from canvas (characters + named images)
  const mentionItems = useMentionItems();

  // Unit 2 middle state: bar still reads the 8 generation params from the
  // global store and bundles them into a DerivedParams shape so
  // useGenerationHandlers can stop reading from the store directly. Unit 3
  // replaces this with useState + deriveInitialParams(selection).
  const generationParams = useMemo(
    () => ({
      currentModel,
      currentVideoModel,
      mediaMode,
      aspectRatio,
      videoAspectRatio,
      imageSize,
      numberOfImages,
      videoDuration,
    }),
    [
      currentModel,
      currentVideoModel,
      mediaMode,
      aspectRatio,
      videoAspectRatio,
      imageSize,
      numberOfImages,
      videoDuration,
    ],
  );

  // Generation handlers (extracted hook)
  const {
    handleGenerate,
    handleInpaint,
    isVideo,
    isInpainting,
    isSubmitting,
    editMode: currentEditMode,
  } = useGenerationHandlers({
    selection,
    prompt,
    setPrompt,
    manualRefImages,
    generationParams,
  });

  // Submit handler for the prompt editor (Enter key)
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

  // Clear manual refs on selection change
  // biome-ignore lint/correctness/useExhaustiveDependencies: selectionKey intentionally triggers reset
  useEffect(() => {
    setManualRefImages([]);
  }, [selectionKey]);

  // TODO(per-selection-refactor): This effect writes selection meta back into
  // the global useAIStore, causing cross-selection pollution (selecting image A
  // silently overwrites the bar's params; selecting image B later inherits A's
  // settings). Should be refactored so the bar derives its params per-selection
  // without writing to a shared store. Tracked separately — this inherit
  // behavior is kept for backwards compatibility until then.
  // Inherit generation params when selected shapes change
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally keyed on selectionKey only
  useEffect(() => {
    if (!selectionKey) return;
    const image =
      selection.type === "single-image"
        ? selection.image
        : selection.type === "multi-image"
          ? selection.images[0]
          : null;
    const meta = image?.meta ?? (selection.type === "single-placeholder" ? selection.meta : null);
    if (!meta || meta.source === "uploaded") return;
    // Sync UI to the selected image's meta. We sync to the model FIRST, which
    // may reset unsupported aspectRatio/imageSize via setCurrentModel's fallback
    // logic. Then we only restore meta values that are actually supported by
    // the new model — otherwise we'd reintroduce illegal combinations (e.g.
    // seedream-4.5 + 1K, where 1K isn't in the model's supportedSizes).
    let activeModel: ReturnType<typeof getImageModelConfig> | null = null;
    if (meta.modelId) {
      try {
        activeModel = getImageModelConfig(meta.modelId as AIModel);
        if (activeModel) setCurrentModel(activeModel);
      } catch {
        // Unknown model, skip
      }
    }
    if (
      meta.aspectRatio &&
      (!activeModel || activeModel.supportedAspectRatios.includes(meta.aspectRatio as AspectRatio))
    ) {
      setAspectRatio(meta.aspectRatio as AspectRatio);
    }
    if (
      meta.imageSize &&
      (!activeModel || activeModel.supportedSizes.includes(meta.imageSize as ImageSize))
    ) {
      setImageSize(meta.imageSize as ImageSize);
    }
    if (selection.type === "single-placeholder") setMediaMode(selection.mediaType);
  }, [selectionKey]);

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
    (nextAspectRatio: "16:9" | "9:16" | "1:1") => {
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
        isSubmitting={isSubmitting}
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
