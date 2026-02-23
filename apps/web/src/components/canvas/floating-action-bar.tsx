import { useSelectionState } from "@/hooks/use-selection-state";
import { requestCanvasSave } from "@/lib/canvas-events";
import {
  createPlaceholderShape,
  findNonOverlappingPosition,
  getPlaceholderDimensions,
  removePlaceholderShape,
  updatePlaceholderWithImage,
} from "@/lib/image-assets";
import { MAX_CONCURRENT_TASKS, useAIStore } from "@/stores/use-ai-store";
import { AlertCircle, ArrowRight, Loader2, Settings, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useEditor } from "tldraw";
import { SettingsPanel } from "./settings-panel";

// Minimum width for the floating action bar
const MIN_BAR_WIDTH = 440;
// Gap below the selection bounding box
const POSITION_GAP = 16;

export function FloatingActionBar() {
  const editor = useEditor();
  const { selection, screenPosition, isDragging } = useSelectionState();
  const {
    generatingTasks,
    generateImages,
    startGenerating,
    completeGenerating,
    failGenerating,
    error,
    clearError,
    currentModel,
    aspectRatio,
    numberOfImages,
    editMode,
    inpaintTarget,
    exitInpaintMode,
    inpaintImage,
    isInpainting,
  } = useAIStore();

  const [prompt, setPrompt] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // Auto-dismiss error after 5 seconds
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(clearError, 5000);
    return () => clearTimeout(timer);
  }, [error, clearError]);

  // Close settings when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setShowSettings(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const generatingCount = generatingTasks.size;
  const canStartNewTask = generatingCount < MAX_CONCURRENT_TASKS;

  // Get selected image IDs for generation
  const getSelectedImageIds = useCallback((): string[] => {
    if (selection.type === "single-image") return [selection.shapeId];
    if (selection.type === "multi-image") return selection.images.map((img) => img.id);
    return [];
  }, [selection]);

  // Get selected image sources as base64 for reference (API expects base64, not URLs)
  const getSelectedImageBase64s = useCallback(async (): Promise<string[]> => {
    const urls: string[] = [];
    if (selection.type === "single-image") urls.push(selection.image.src);
    else if (selection.type === "multi-image") urls.push(...selection.images.map((img) => img.src));
    if (urls.length === 0) return [];

    const results = await Promise.all(
      urls.map(async (url) => {
        const res = await fetch(url);
        const blob = await res.blob();
        return new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      }),
    );
    return results;
  }, [selection]);

  const handleGenerate = async () => {
    if (!prompt.trim() || !canStartNewTask) return;

    const currentPrompt = prompt.trim();
    const currentAspectRatio = aspectRatio;
    const currentNumberOfImages = numberOfImages;

    const { width: placeholderWidth, height: placeholderHeight } =
      getPlaceholderDimensions(currentAspectRatio);
    const anchorShapeIds = getSelectedImageIds();
    const placeholders: Array<{ taskId: string; shapeId: string }> = [];
    const lastPosition = findNonOverlappingPosition(
      editor,
      anchorShapeIds,
      placeholderWidth,
      placeholderHeight,
    );

    for (let i = 0; i < currentNumberOfImages; i++) {
      const taskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${i}`;
      const position = {
        x: lastPosition.x + i * (placeholderWidth + 20),
        y: lastPosition.y + placeholderHeight / 2,
        anchorLeft: true,
      };

      const shapeId = createPlaceholderShape(editor, {
        taskId,
        aspectRatio: currentAspectRatio,
        modelId: currentModel.id,
        modelName: currentModel.name,
        prompt: currentPrompt,
        imageSize: currentAspectRatio,
        position,
      });

      placeholders.push({ taskId, shapeId });
      startGenerating(taskId, shapeId, currentPrompt);
    }

    setPrompt("");

    const referenceImages = await getSelectedImageBase64s();

    try {
      const result = await generateImages(
        currentPrompt,
        referenceImages.length > 0 ? referenceImages : undefined,
      );

      for (let i = 0; i < result.images.length && i < placeholders.length; i++) {
        const { imageUrl, imageId } = result.images[i];
        const { taskId, shapeId } = placeholders[i];
        await updatePlaceholderWithImage(editor, shapeId, imageUrl, imageId);
        completeGenerating(taskId, imageUrl, imageId);
      }

      requestCanvasSave();
    } catch (err) {
      console.error("Failed to generate images:", err);
      for (const { taskId, shapeId } of placeholders) {
        removePlaceholderShape(editor, shapeId);
        const errorMessage = err instanceof Error ? err.message : "未知错误";
        failGenerating(taskId, errorMessage);
      }
    }
  };

  const handleInpaint = async () => {
    if (!prompt.trim() || !inpaintTarget || isInpainting) return;

    const currentPrompt = prompt.trim();
    const exportMask = (window as unknown as { __exportInpaintMask?: () => string })
      .__exportInpaintMask;
    if (!exportMask) {
      console.error("Mask export function not found");
      return;
    }

    const maskData = exportMask();
    if (!maskData) {
      alert("请先在图片上绘制需要重绘的区域");
      return;
    }

    setPrompt("");

    try {
      const { imageUrl, imageId } = await inpaintImage(maskData, currentPrompt);
      await updatePlaceholderWithImage(editor, inpaintTarget.shapeId, imageUrl, imageId);
      requestCanvasSave();
      exitInpaintMode();
    } catch (err) {
      console.error("Failed to inpaint image:", err);
      const errorMessage = err instanceof Error ? err.message : "局部重绘失败";
      failGenerating("inpaint", errorMessage);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (editMode === "inpaint") {
        handleInpaint();
      } else {
        handleGenerate();
      }
    }
  };

  // Hide when nothing selected, dragging, or in non-normal edit mode (unless inpaint)
  const isVisible =
    selection.type !== "none" && !isDragging && (editMode === "normal" || editMode === "inpaint");

  if (!isVisible || !screenPosition) return null;

  // Calculate position: below bounding box, centered
  const viewportHeight = window.innerHeight;
  const barHeight = 160; // Estimated height of the floating bar
  const spaceBelow = viewportHeight - screenPosition.bottomY - POSITION_GAP;
  const flipAbove = spaceBelow < barHeight + 40;

  const top = flipAbove
    ? screenPosition.topY - POSITION_GAP - barHeight
    : screenPosition.bottomY + POSITION_GAP;

  // Placeholder text based on selection
  const getPlaceholder = () => {
    if (editMode === "inpaint") return "描述你想要在选定区域生成的内容...";
    if (selection.type === "single-image") return "描述你想要的变化...";
    if (selection.type === "multi-image") {
      if (selection.count === 2) return "描述过渡效果...";
      return "描述整体风格...";
    }
    return "描述你想要的变化...";
  };

  // Action buttons based on selection
  const getActionButtons = () => {
    if (editMode === "inpaint") return null;
    if (selection.type === "single-image") {
      return (
        <div className="flex items-center gap-1.5">
          <ActionPill label="变体" active />
        </div>
      );
    }
    if (selection.type === "multi-image") {
      return (
        <div className="flex items-center gap-1.5">
          <ActionPill label="变体" active />
          {selection.count === 2 && <ActionPill label="风格迁移" />}
        </div>
      );
    }
    return null;
  };

  return (
    <div
      ref={barRef}
      className="pointer-events-auto fixed z-[200]"
      style={{
        left: screenPosition.centerX,
        top,
        transform: "translateX(-50%)",
        minWidth: MIN_BAR_WIDTH,
      }}
    >
      {/* Error Toast */}
      {error && (
        <div className="mb-3 w-full">
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 shadow-lg">
            <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-500" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-red-800">生成失败</p>
              <p className="mt-0.5 break-words text-sm text-red-600">{error}</p>
            </div>
            <button
              type="button"
              onClick={clearError}
              className="flex-shrink-0 text-red-400 transition-colors hover:text-red-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-gray-200 bg-white shadow-2xl">
        {/* Action Buttons Row */}
        {getActionButtons() && (
          <div className="border-b border-gray-100 px-4 py-2.5">{getActionButtons()}</div>
        )}

        {/* Inpainting Mode Indicator */}
        {editMode === "inpaint" && (
          <div className="border-b border-purple-100 bg-purple-50 px-4 py-2">
            <p className="text-sm text-purple-700">
              局部重绘模式 - 在图片上绘制需要重绘的区域，然后输入描述
            </p>
          </div>
        )}

        {/* Selected Images Preview (multi-image) */}
        {selection.type === "multi-image" && (
          <div className="border-b border-gray-100 px-4 py-2.5">
            <p className="text-xs text-gray-500">已选择 {selection.count} 张参考图</p>
          </div>
        )}

        {/* Prompt Textarea */}
        <div className="px-4 py-3">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyPress}
            placeholder={getPlaceholder()}
            className="w-full resize-none border-none bg-transparent text-sm leading-relaxed placeholder-gray-400 outline-none"
            rows={2}
            style={{ minHeight: "48px", maxHeight: "120px" }}
            onInput={(e) => {
              const target = e.target as HTMLTextAreaElement;
              target.style.height = "auto";
              target.style.height = `${Math.min(target.scrollHeight, 120)}px`;
            }}
          />
        </div>

        {/* Bottom Bar: Settings + Status + Generate */}
        <div className="flex items-center justify-between border-t border-gray-100 px-4 py-2.5">
          {/* Left: Settings button */}
          <div className="relative" ref={settingsRef}>
            <button
              type="button"
              onClick={() => setShowSettings(!showSettings)}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors ${
                showSettings
                  ? "bg-gray-200 text-gray-800"
                  : "text-gray-500 hover:bg-gray-100 hover:text-gray-700"
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              <span>{currentModel.name}</span>
              <span className="text-gray-400">·</span>
              <span>{aspectRatio}</span>
              {numberOfImages > 1 && (
                <>
                  <span className="text-gray-400">·</span>
                  <span>x{numberOfImages}</span>
                </>
              )}
            </button>

            {/* Settings Panel (expands upward) */}
            {showSettings && <SettingsPanel />}
          </div>

          {/* Right: Status + Generate Button */}
          <div className="flex items-center gap-2.5">
            {isInpainting ? (
              <p className="text-xs text-gray-500">正在重绘...</p>
            ) : generatingCount > 0 ? (
              <p className="text-xs text-gray-500">生成中 {generatingCount}</p>
            ) : null}

            {editMode === "inpaint" ? (
              <button
                type="button"
                onClick={handleInpaint}
                disabled={!prompt.trim() || isInpainting}
                className="flex h-8 items-center gap-1.5 rounded-lg bg-purple-600 px-3 text-white transition-colors hover:bg-purple-700 disabled:cursor-not-allowed disabled:bg-gray-300"
              >
                {isInpainting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <ArrowRight className="h-4 w-4" />
                    <span className="text-sm font-medium">重绘</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGenerate}
                disabled={!prompt.trim() || !canStartNewTask}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-600 text-white transition-colors hover:bg-purple-700 disabled:cursor-not-allowed disabled:bg-gray-300"
                title={!canStartNewTask ? `最多同时生成 ${MAX_CONCURRENT_TASKS} 张图片` : "生成"}
              >
                {generatingCount > 0 ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// Action pill button
function ActionPill({ label, active }: { label: string; active?: boolean }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
        active ? "bg-purple-100 text-purple-700" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
      }`}
    >
      {label}
    </span>
  );
}
