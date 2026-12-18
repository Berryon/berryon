import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  CheckIcon,
  CursorIcon,
  EraserIcon,
  PaletteIcon,
  PencilSimpleIcon,
} from "@phosphor-icons/react";
import { getImageModelConfig, quoteImageMicroUsd } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  DefaultStylePanelContent,
  type TLFrameShape,
  useEditor,
  useRelevantStyles,
  useValue,
} from "tldraw";
import { Button } from "@/components/ui/button";
import { OverlayLayer } from "@/components/ui/overlay-layer";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/lib/auth-client";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placePlaceholderNextToShape } from "@/lib/canvas-placement";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { createPlaceholderShape } from "@/lib/image-assets";
import {
  getSketchDimensions,
  isSketchBoard,
  renderSketchBoard,
  SKETCH_MODELS,
  SKETCH_RATIOS,
} from "@/lib/sketch-board";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { focusAnnotationShape, getEditingViewport } from "./annotation-edit-overlay-layout";
import { toDirectGenerationMessages } from "./chat-direct-generation-history";
import { uploadReferenceImageFile } from "./reference-image-upload";
import { useCanvasCost } from "./use-canvas-cost";
import { useSketchEditSession } from "./use-sketch-edit-session";

export function SketchBoardPanel({
  projectId,
  onEditingChange,
}: {
  projectId: string;
  onEditingChange: (editing: boolean) => void;
}) {
  const { data: session } = useSession();
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const quoteCost = useCanvasCost();
  const { board, screenBounds, editing, startEditing, finishEditing } =
    useSketchEditSession(onEditingChange);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const mounted = useRef(true);
  const styles = useRelevantStyles();
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const tool = useValue("sketch tool", () => editor.getCurrentToolId(), [editor]);
  const shapeCount = useValue(
    "sketch contents",
    () => (board ? editor.getShapeAndDescendantIds([board.id]).size - 1 : 0),
    [editor, board],
  );
  if (!isSketchBoard(board) || !screenBounds) return null;
  const viewport = getEditingViewport(editor);
  const panelWidth = Math.min(640, Math.max(360, screenBounds.w), viewport.w - 24);
  const prompt = typeof board.meta.sketchPrompt === "string" ? board.meta.sketchPrompt : "";
  const model = SKETCH_MODELS.find((id) => id === board.meta.sketchModel) ?? SKETCH_MODELS[0];
  const dimensions = getSketchDimensions(board.props.w, board.props.h);
  const { cost, approvedMicroUsd } = quoteCost(
    () =>
      quoteImageMicroUsd({
        modelId: model,
        referenceImageCount: 1,
        quality: "medium",
        ...dimensions,
      }).microUsd,
  );

  const updateMeta = (patch: Record<string, string>) => {
    editor.updateShape({
      id: board.id,
      type: "frame",
      meta: sanitizeSerializableMeta({ ...board.meta, ...patch }),
    });
    requestCanvasSave();
  };
  const submit = async () => {
    if (!session || submitting.current || !prompt.trim() || shapeCount < 1) return;
    submitting.current = true;
    setBusy(true);
    try {
      if (await promptFirstPurchase(session.user.id)) return;
      if (useAIStore.getState().projectId !== projectId) return;
      const file = await renderSketchBoard(editor, board);
      const reference = await uploadReferenceImageFile({ projectId, file });
      const store = useGenerationTaskStore.getState();
      const task = await store.submitImageTask(
        {
          projectId,
          model,
          prompt: `${prompt.trim()}\n\nUse the reference sketch to guide composition, object positions, and proportions. Turn it into a finished image in the requested style. Do not reproduce sketch marks unless requested.`,
          referenceImages: [reference.r2Url],
          numberOfImages: 1,
          quality: "medium",
          imageSize: "1K",
          ...dimensions,
        },
        approvedMicroUsd,
      );
      if (!mounted.current) return;
      const shapeId = createPlaceholderShape(editor, {
        taskId: task.id,
        outputIndex: 0,
        modelId: model,
        modelName: getImageModelConfig(model).name,
        prompt,
        aspectRatio: dimensions.aspectRatio,
        imageSize: "1K",
        mediaType: "image",
        source: "generating",
        position: placePlaceholderNextToShape(editor, board.id, dimensions.aspectRatio),
      });
      store.bindTask(task, shapeId);
      useAgentStore
        .getState()
        .appendNewerMessages(
          projectId,
          toDirectGenerationMessages([task], new Map([[task.id, prompt]])),
        );
      requestCanvasSave();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("sketchBoard.failed"));
    } finally {
      submitting.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <OverlayLayer.Provider value={120}>
      <section
        aria-label={t("sketchBoard.title")}
        className="pointer-events-none fixed inset-0 z-120"
        style={{ overscrollBehavior: "contain" }}
        onPointerDown={(event) => event.stopPropagation()}
        onWheel={(event) => {
          if (Math.abs(event.deltaX) > 0) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        {editing && (
          <>
            <div
              className="pointer-events-auto absolute inset-x-0 top-0 bg-background/60"
              style={{ height: Math.max(0, screenBounds.y) }}
            />
            <div
              className="pointer-events-auto absolute inset-x-0 bottom-0 bg-background/60"
              style={{ top: screenBounds.y + screenBounds.h }}
            />
            <div
              className="pointer-events-auto absolute left-0 bg-background/60"
              style={{
                top: screenBounds.y,
                width: Math.max(0, screenBounds.x),
                height: screenBounds.h,
              }}
            />
            <div
              className="pointer-events-auto absolute right-0 bg-background/60"
              style={{
                top: screenBounds.y,
                left: screenBounds.x + screenBounds.w,
                height: screenBounds.h,
              }}
            />
          </>
        )}
        <div
          className="absolute"
          style={{
            left: screenBounds.x,
            top: screenBounds.y,
            width: screenBounds.w,
            height: screenBounds.h,
          }}
        >
          <div
            className="pointer-events-auto absolute flex w-max max-w-[calc(100vw-24px)] flex-wrap items-center justify-center gap-1 rounded-xl border border-border bg-popover p-1.5 shadow-lg"
            style={{
              left: "50%",
              transform: "translateX(-50%)",
              bottom: "calc(100% + 12px)",
            }}
          >
            <span className="px-2 text-xs text-muted-foreground max-sm:hidden">
              {t(editing ? "sketchBoard.editing" : "sketchBoard.title")}
            </span>
            <div className="flex gap-0.5">
              {(
                [
                  { id: "draw", Icon: PencilSimpleIcon },
                  { id: "eraser", Icon: EraserIcon },
                  { id: "select", Icon: CursorIcon },
                ] as const
              ).map(({ id, Icon }) => (
                <Button
                  key={id}
                  size={!editing && id === "draw" ? "sm" : "icon"}
                  variant={tool === id ? "secondary" : "ghost"}
                  aria-label={t(
                    !editing && id === "draw" ? "sketchBoard.edit" : `sketchBoard.${id}`,
                  )}
                  title={t(`sketchBoard.${id}`)}
                  onClick={() => {
                    if (!editing && id !== "select") startEditing(board.id, id);
                    else {
                      editor.setCurrentTool(id);
                      editor.focus();
                    }
                  }}
                >
                  <Icon />
                  {!editing && id === "draw" && t("sketchBoard.edit")}
                </Button>
              ))}
              <Popover>
                <PopoverTrigger asChild>
                  <Button size="icon" variant="ghost" aria-label={t("sketchBoard.style")}>
                    <PaletteIcon />
                  </Button>
                </PopoverTrigger>
                <PopoverContent side="bottom" className="w-auto p-2">
                  <DefaultStylePanelContent styles={styles} />
                </PopoverContent>
              </Popover>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t("sketchBoard.undo")}
                onClick={() => {
                  editor.undo();
                  requestCanvasSave();
                }}
              >
                <ArrowCounterClockwiseIcon />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t("sketchBoard.redo")}
                onClick={() => {
                  editor.redo();
                  requestCanvasSave();
                }}
              >
                <ArrowClockwiseIcon />
              </Button>
            </div>
            <Button size="sm" variant="secondary" disabled={busy} onClick={finishEditing}>
              <CheckIcon />
              {t("sketchBoard.done")}
            </Button>
          </div>
          <div
            className="pointer-events-auto absolute -translate-x-1/2 rounded-xl border border-border bg-popover p-3 shadow-lg"
            style={{
              left: "50%",
              top: "calc(100% + 12px)",
              width: panelWidth,
            }}
          >
            <Textarea
              aria-label={t("sketchBoard.prompt")}
              placeholder={t("sketchBoard.placeholder")}
              value={prompt}
              disabled={busy}
              className="mb-2 min-h-16 max-h-32 resize-none border-0 bg-background text-sm"
              onChange={(event) => updateMeta({ sketchPrompt: event.target.value })}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={model}
                disabled={busy}
                onValueChange={(value) => updateMeta({ sketchModel: value })}
              >
                <SelectTrigger
                  aria-label={t("sketchBoard.model")}
                  className="min-w-0 flex-1 text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SKETCH_MODELS.map((id) => (
                    <SelectItem key={id} value={id}>
                      {getImageModelConfig(id).name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={dimensions.aspectRatio}
                disabled={busy}
                onValueChange={(value) => {
                  const [w, h] = value.split(":").map(Number);
                  editor.updateShape<TLFrameShape>({
                    id: board.id,
                    type: "frame",
                    props: { h: (board.props.w * h) / w },
                  });
                  if (editing) focusAnnotationShape(editor, board.id);
                  requestCanvasSave();
                }}
              >
                <SelectTrigger aria-label={t("sketchBoard.ratio")} className="w-20 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SKETCH_RATIOS.map((ratio) => (
                    <SelectItem key={ratio} value={ratio}>
                      {ratio}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                className="ml-auto"
                disabled={busy || !prompt.trim() || shapeCount < 1}
                onClick={() => void submit()}
              >
                {busy
                  ? t("sketchBoard.submitting")
                  : cost
                    ? t("sketchBoard.generate", { cost })
                    : t("actionBar.generateImage")}
              </Button>
            </div>
          </div>
        </div>
      </section>
    </OverlayLayer.Provider>
  );
}
