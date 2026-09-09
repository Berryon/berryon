import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  CursorIcon,
  EraserIcon,
  PaletteIcon,
  PencilSimpleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { getImageModelConfig, quoteImageCredits } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  DefaultStylePanelContent,
  type TLFrameShape,
  type TLShapeId,
  useEditor,
  useRelevantStyles,
  useValue,
} from "tldraw";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placePlaceholderNextToShape } from "@/lib/canvas-placement";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { createPlaceholderShape } from "@/lib/image-assets";
import {
  getSketchDimensions,
  isSketchBoard,
  renderSketchBoard,
  SKETCH_MODELS,
  SKETCH_RATIOS,
} from "@/lib/sketch-board";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { uploadReferenceImageFile } from "./reference-image-upload";

export function SketchBoardPanel({ projectId }: { projectId: string }) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const [activeId, setActiveId] = useState<TLShapeId | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const mounted = useRef(true);
  const styles = useRelevantStyles();
  const selected = useValue("selected sketch board", () => {
    const shape = editor.getSelectedShapes()[0];
    if (!shape) return undefined;
    return [shape, ...editor.getShapeAncestors(shape)].find(isSketchBoard)?.id ?? null;
  }, [editor]);
  useEffect(() => {
    if (selected !== undefined) setActiveId(selected);
  }, [selected]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const board = useValue(
    "active sketch board",
    () => (activeId ? editor.getShape(activeId) : undefined),
    [editor, activeId],
  );
  const tool = useValue("sketch tool", () => editor.getCurrentToolId(), [editor]);
  const shapeCount = useValue(
    "sketch contents",
    () => (activeId ? editor.getShapeAndDescendantIds([activeId]).size - 1 : 0),
    [editor, activeId],
  );
  if (!isSketchBoard(board)) return null;
  const prompt = typeof board.meta.sketchPrompt === "string" ? board.meta.sketchPrompt : "";
  const model = SKETCH_MODELS.find((id) => id === board.meta.sketchModel) ?? SKETCH_MODELS[0];
  const dimensions = getSketchDimensions(board.props.w, board.props.h);
  const credits = quoteImageCredits({
    modelId: model,
    quality: "medium",
    ...dimensions,
  }).finalCredits;

  const updateMeta = (patch: Record<string, string>) => {
    editor.updateShape({
      id: board.id,
      type: "frame",
      meta: sanitizeSerializableMeta({ ...board.meta, ...patch }),
    });
    requestCanvasSave();
  };
  const submit = async () => {
    if (submitting.current || !prompt.trim() || shapeCount < 1) return;
    submitting.current = true;
    setBusy(true);
    try {
      const file = await renderSketchBoard(editor, board);
      const reference = await uploadReferenceImageFile({ projectId, file });
      const store = useGenerationTaskStore.getState();
      const task = await store.submitImageTask({
        projectId,
        model,
        prompt: `${prompt.trim()}\n\nUse the reference sketch to guide composition, object positions, and proportions. Turn it into a finished image in the requested style. Do not reproduce sketch marks unless requested.`,
        referenceImages: [reference.r2Url],
        numberOfImages: 1,
        quality: "medium",
        imageSize: "1K",
        ...dimensions,
      });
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
      requestCanvasSave();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("sketchBoard.failed"));
    } finally {
      submitting.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <section
      aria-label={t("sketchBoard.title")}
      className="pointer-events-auto absolute bottom-20 left-3 z-50 w-72 max-w-[calc(100vw-24px)] rounded-xl border border-border bg-popover/95 p-3 shadow-lg backdrop-blur-md md:bottom-6 md:left-24"
      style={{ overscrollBehavior: "contain" }}
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => {
        if (Math.abs(event.deltaX) > 0) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-medium">{t("sketchBoard.title")}</span>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          aria-label={t("sketchBoard.close")}
          onClick={() => setActiveId(null)}
        >
          <XIcon />
        </Button>
      </div>
      <p className="mb-3 text-xs text-muted-foreground">{t("sketchBoard.hint")}</p>
      <div className="mb-3 flex gap-1">
        {(
          [
            { id: "draw", Icon: PencilSimpleIcon },
            { id: "eraser", Icon: EraserIcon },
            { id: "select", Icon: CursorIcon },
          ] as const
        ).map(({ id, Icon }) => (
          <Button
            key={id}
            size="icon"
            variant={tool === id ? "secondary" : "ghost"}
            aria-label={t(`sketchBoard.${id}`)}
            title={t(`sketchBoard.${id}`)}
            onClick={() => {
              editor.setCurrentTool(id);
              editor.focus();
            }}
          >
            <Icon />
          </Button>
        ))}
        <Popover>
          <PopoverTrigger asChild>
            <Button size="icon" variant="ghost" aria-label={t("sketchBoard.style")}>
              <PaletteIcon />
            </Button>
          </PopoverTrigger>
          <PopoverContent side="top" className="w-auto p-2">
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
      <div className="mb-2 flex gap-2">
        <Select
          value={model}
          disabled={busy}
          onValueChange={(value) => updateMeta({ sketchModel: value })}
        >
          <SelectTrigger aria-label={t("sketchBoard.model")} className="min-w-0 flex-1 text-xs">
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
      </div>
      <Textarea
        aria-label={t("sketchBoard.prompt")}
        placeholder={t("sketchBoard.placeholder")}
        value={prompt}
        disabled={busy}
        className="min-h-20 text-sm"
        onChange={(event) => updateMeta({ sketchPrompt: event.target.value })}
      />
      <Button
        className="mt-3 w-full"
        disabled={busy || !prompt.trim() || shapeCount < 1}
        onClick={() => void submit()}
      >
        {busy ? t("sketchBoard.submitting") : t("sketchBoard.generate", { credits })}
      </Button>
    </section>
  );
}
