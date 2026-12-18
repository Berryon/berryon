import { ArrowRightIcon, LightningIcon, XIcon } from "@phosphor-icons/react";
import { getVideoModelConfig, quoteVideoEditMicroUsd, type VideoResolution } from "@repo/shared";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditor } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { deriveMentionItemsFromRefs } from "@/hooks/use-mention-items";
import type { SelectionScreenPosition, SelectionState } from "@/hooks/use-selection-state";
import { useSession } from "@/lib/auth-client";
import { requestCanvasSave } from "@/lib/canvas-events";
import { generateNameFromPrompt } from "@/lib/card-name-utils";
import { promptFirstPurchase } from "@/lib/first-purchase";
import {
  createPlaceholderShape,
  findNonOverlappingPosition,
  getVideoPlaceholderDimensions,
} from "@/lib/image-assets";
import { enhancePrompt } from "@/lib/prompt-builder";
import { DEFAULT_VIDEO_RESOLUTION, VIDEO_RESOLUTIONS } from "@/stores/ai-store-constants";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { getViewportBoundedFloatingBarCenterX } from "./floating-bar-position";
import { PromptEditor } from "./prompt-editor";
import { reorderReferenceImages } from "./reference-image-order";
import { resolveReferenceImageUrls } from "./reference-image-resolver";
import { ReferenceImageRow, type RefImage } from "./reference-image-row";
import { createUploadingReferenceImage, uploadReferenceImageRefs } from "./reference-image-upload";
import { useCanvasCost } from "./use-canvas-cost";

const POSITION_GAP = 16;
const MAX_VIDEO_EDIT_REFS = 5;

interface VideoEditBarProps {
  selection: Extract<SelectionState, { type: "single-video" }>;
  screenPosition: SelectionScreenPosition;
  onClose: () => void;
}

export function VideoEditBar({ selection, screenPosition, onClose }: VideoEditBarProps) {
  const { data: session } = useSession();
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const quoteCost = useCanvasCost();
  const projectId = useAIStore((state) => state.projectId);
  const enterPickRefImageModeForGeneration = useAIStore(
    (state) => state.enterPickRefImageModeForGeneration,
  );
  const submitVideoEditTask = useGenerationTaskStore((state) => state.submitVideoEditTask);
  const bindTask = useGenerationTaskStore((state) => state.bindTask);

  const [prompt, setPrompt] = useState("");
  const [resolution, setResolution] = useState<VideoResolution>(DEFAULT_VIDEO_RESOLUTION);
  const [refImages, setRefImages] = useState<RefImage[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const model = useMemo(() => getVideoModelConfig("happy-horse"), []);
  const mentionItems = useMemo(() => deriveMentionItemsFromRefs(refImages, t), [refImages, t]);
  const quoteDuration = useMemo(() => {
    const duration = selection.video.duration;
    if (!duration || duration < 3 || duration > 60) {
      return undefined;
    }
    return Math.round(duration);
  }, [selection.video.duration]);
  const { cost, approvedMicroUsd } =
    quoteDuration === undefined
      ? {}
      : quoteCost(
          () =>
            quoteVideoEditMicroUsd({
              duration: quoteDuration,
              resolution,
            }).microUsd,
        );

  const addRefImage = useCallback(
    (ref: RefImage) => {
      setRefImages((prev) => {
        if (prev.length >= MAX_VIDEO_EDIT_REFS) {
          toast.info(t("actionBar.videoEdit.referenceLimit", { count: MAX_VIDEO_EDIT_REFS }));
          return prev;
        }
        if (prev.some((existing) => existing.id === ref.id)) {
          return prev;
        }
        return [...prev, ref];
      });
    },
    [t],
  );

  const handleRemoveRef = useCallback((id: string) => {
    setRefImages((prev) => prev.filter((ref) => ref.id !== id));
  }, []);

  const handleReorderRefs = useCallback((activeId: string, overId: string) => {
    setRefImages((prev) => reorderReferenceImages(prev, activeId, overId));
  }, []);

  const handleUploadRef = useCallback(() => {
    if (!projectId) {
      toast.error(t("errors.projectIdMissing"));
      return;
    }
    if (refImages.length >= MAX_VIDEO_EDIT_REFS) {
      toast.info(t("actionBar.videoEdit.referenceLimit", { count: MAX_VIDEO_EDIT_REFS }));
      return;
    }

    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const ref = createUploadingReferenceImage(file);
      addRefImage(ref);
      uploadReferenceImageRefs({
        projectId,
        refs: [ref],
        updateRefs: setRefImages,
        onError: (error) =>
          toast.error(error instanceof Error ? error.message : t("errors.uploadFailed")),
      });
    };
    input.click();
  }, [addRefImage, projectId, refImages.length, t]);

  const handlePickFromCanvas = useCallback(() => {
    if (refImages.length >= MAX_VIDEO_EDIT_REFS) {
      toast.info(t("actionBar.videoEdit.referenceLimit", { count: MAX_VIDEO_EDIT_REFS }));
      return;
    }

    enterPickRefImageModeForGeneration((pickedShapeId: string, src: string) => {
      addRefImage({ id: `canvas-${pickedShapeId}`, src, locked: false });
    });
  }, [addRefImage, enterPickRefImageModeForGeneration, refImages.length, t]);

  const handleSubmit = useCallback(async () => {
    const currentPrompt = prompt.trim();
    if (!session || !currentPrompt || !projectId || isSubmitting) return;

    const inputDuration = selection.video.duration;
    if (!inputDuration || inputDuration < 3 || inputDuration > 60) {
      toast.error(t("actionBar.videoEdit.durationUnsupported"));
      return;
    }

    setIsSubmitting(true);
    try {
      const referenceImageUrls = resolveReferenceImageUrls(refImages);
      if (await promptFirstPurchase(session.user.id)) return;
      if (useAIStore.getState().projectId !== projectId) return;
      setPrompt("");
      const aspectRatio = `${selection.video.width}:${selection.video.height}`;
      const placeholderDims = getVideoPlaceholderDimensions(aspectRatio);
      const task = await submitVideoEditTask(
        {
          projectId,
          prompt: enhancePrompt(currentPrompt),
          videoUrl: selection.video.src,
          inputDuration: Math.round(inputDuration),
          inputWidth: Math.round(selection.video.width),
          inputHeight: Math.round(selection.video.height),
          referenceImages: referenceImageUrls.length > 0 ? referenceImageUrls : undefined,
          resolution,
          model: "happy-horse",
        },
        approvedMicroUsd,
      );

      const position = findNonOverlappingPosition(
        editor,
        [selection.shapeId],
        placeholderDims.width,
        placeholderDims.height,
      );
      const shapeId = createPlaceholderShape(editor, {
        taskId: task.id,
        outputIndex: 0,
        aspectRatio,
        modelId: "happy-horse",
        modelName: t("actionBar.videoEdit.title"),
        prompt: currentPrompt,
        imageSize: "1K",
        mediaType: "video",
        source: "generating",
        duration: inputDuration,
        resolution,
        sourceVideoUrl: selection.video.src,
        name: generateNameFromPrompt(currentPrompt, t("actionBar.videoCardName")),
        position: {
          x: position.x,
          y: position.y + placeholderDims.height / 2,
          anchorLeft: true,
        },
      });

      bindTask(task, shapeId);
      requestCanvasSave();
      editor.selectNone();
    } catch (error) {
      console.error("Failed to edit video:", error);
      toast.dismiss();
      toast.error(error instanceof Error ? error.message : t("actionBar.videoEdit.failed"), {
        duration: Number.POSITIVE_INFINITY,
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [
    approvedMicroUsd,
    bindTask,
    editor,
    isSubmitting,
    projectId,
    prompt,
    refImages,
    resolution,
    session,
    selection,
    submitVideoEditTask,
    t,
  ]);

  const top = screenPosition.bottomY + POSITION_GAP;
  const submitDisabled = !prompt.trim() || isSubmitting;

  return (
    <div
      className="pointer-events-auto fixed z-50"
      style={{
        left: getViewportBoundedFloatingBarCenterX(
          screenPosition.centerX,
          typeof window === "undefined" ? undefined : window.innerWidth,
        ),
        top,
        transform: "translateX(-50%)",
        minWidth: "min(480px, calc(100vw - 48px))",
        width: "min(620px, calc(100vw - 48px))",
        overscrollBehavior: "contain",
      }}
      onWheel={(event) => {
        if (Math.abs(event.deltaX) > 0) event.preventDefault();
      }}
    >
      <div className="relative overflow-visible rounded-[16px] border border-border/80 bg-popover/75 backdrop-blur-md">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-12 rounded-t-[16px] bg-[linear-gradient(180deg,hsl(var(--background)/0.72),transparent)]" />

        <div className="relative flex items-center justify-between px-3.5 py-2">
          <p className="text-xs font-medium text-muted-foreground">
            {t("actionBar.videoEdit.title")}
          </p>
          <div className="flex items-center gap-2">
            <div className="flex rounded-[9px] bg-muted/65 p-0.5">
              {VIDEO_RESOLUTIONS.filter((option) =>
                model.supportedResolutions?.includes(option.value),
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setResolution(option.value)}
                  className={`h-7 rounded-[7px] px-2.5 text-xs font-medium transition-colors ${
                    resolution === option.value
                      ? "bg-background/95 text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-7 w-7 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground"
              aria-label={t("info.close")}
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <ReferenceImageRow
          refs={refImages}
          onRemove={handleRemoveRef}
          onReorder={handleReorderRefs}
          onUpload={handleUploadRef}
          onPickFromCanvas={handlePickFromCanvas}
          maxRefs={5}
          empty
          limitLabel={t("actionBar.videoEdit.referenceLimit", { count: MAX_VIDEO_EDIT_REFS })}
        />

        <div className="px-3.5 pt-2 pb-1">
          <div className="rounded-[10px] bg-muted/60 px-3.5 py-2.5 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.7)]">
            <PromptEditor
              value={prompt}
              onChange={setPrompt}
              onSubmit={() => {
                void handleSubmit();
              }}
              placeholder={t("actionBar.videoEdit.placeholder")}
              mentionItems={mentionItems}
            />
          </div>
        </div>

        <div className="relative flex items-center justify-end whitespace-nowrap px-3 py-1.5">
          <button
            type="button"
            onClick={() => {
              void handleSubmit();
            }}
            aria-busy={isSubmitting}
            disabled={submitDisabled}
            className="flex h-9 items-center overflow-hidden rounded-full bg-primary text-primary-foreground transition-all hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-transparent disabled:text-muted-foreground/50 disabled:ring-1 disabled:ring-border/60 disabled:ring-inset"
            title={t("actionBar.videoEdit.submit")}
          >
            <span className="flex items-center gap-1.5 px-4">
              {isSubmitting ? (
                <BerryOrbit className="size-3.5" />
              ) : (
                <LightningIcon className="h-3.5 w-3.5 text-yellow-400" weight="fill" />
              )}
              {cost && <span className="text-xs font-medium tabular-nums">{cost}</span>}
              <span className="text-xs font-semibold">{t("actionBar.videoEdit.submit")}</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
