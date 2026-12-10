import {
  ArrowCounterClockwiseIcon,
  ArrowRightIcon,
  EraserIcon,
  LightningIcon,
  MapPinIcon,
  PencilSimpleIcon,
  RectangleDashedIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLImageShape, type TLShapeId, useEditor } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { env } from "@/env";
import { useCostLabel } from "@/lib/billing-display";
import { requestCanvasSave } from "@/lib/canvas-events";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { cn } from "@/lib/utils";
import { readAnnotationDraft } from "./annotation-edit-draft";
import { AnnotationEditModelSelect } from "./annotation-edit-model-select";
import { type AnnotationScreenBounds, getEditingViewport } from "./annotation-edit-overlay-layout";
import type {
  AnnotationDrag,
  AnnotationKind,
  AnnotationPromptNode,
  ImageAnnotation,
  NormalizedPoint,
  NormalizedRect,
} from "./annotation-edit-types";
import {
  type AnnotationEditModelId,
  createImageAnnotation,
  DEFAULT_ANNOTATION_EDIT_MODEL_ID,
  getAnnotationEditMicroUsd,
  hasAnnotationEditInstructions,
  moveImageAnnotation,
  normalizeDragRect,
  normalizeImagePoint,
  resizeNormalizedRect,
} from "./annotation-edit-utils";
import {
  AnnotationPromptEditor,
  type AnnotationPromptEditorHandle,
} from "./annotation-prompt-editor";
import { PendingActionLabel } from "./pending-action-label";
import { StudioAnnotateCanvasLayer } from "./studio-annotate-canvas-layer";
import { useSubmitAnnotationEdit } from "./use-submit-annotation-edit";

interface StudioAnnotateTabProps {
  projectId: string;
  shapeId: TLShapeId;
  sourceShape: TLImageShape;
  originalImageUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  screenBounds: AnnotationScreenBounds;
  onClose: (options?: { restoreView?: boolean }) => void;
}

const EMPTY_DOC: AnnotationPromptNode = { type: "doc", content: [{ type: "paragraph" }] };

function createAnnotationId(kind: AnnotationKind) {
  return `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function StudioAnnotateTab({
  projectId,
  shapeId,
  sourceShape,
  originalImageUrl,
  naturalWidth,
  naturalHeight,
  screenBounds,
  onClose,
}: StudioAnnotateTabProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const [initialDraft] = useState(() =>
    readAnnotationDraft(editor.getShape(shapeId)?.meta.annotationDraft),
  );
  const [tool, setTool] = useState<AnnotationKind | "erase">("stroke");
  const [annotations, setAnnotations] = useState<ImageAnnotation[]>(
    initialDraft?.annotations ?? [],
  );
  const [selectedId, setSelectedId] = useState<string | null>(
    initialDraft?.annotations.at(-1)?.id ?? null,
  );
  const [promptDoc, setPromptDoc] = useState<AnnotationPromptNode>(
    initialDraft?.promptDoc ?? EMPTY_DOC,
  );
  const [promptText, setPromptText] = useState("");
  const [modelId, setModelId] = useState<AnnotationEditModelId>(
    initialDraft?.modelId ?? DEFAULT_ANNOTATION_EDIT_MODEL_ID,
  );
  const [draftStroke, setDraftStroke] = useState<NormalizedPoint[]>([]);
  const [draftRect, setDraftRect] = useState<NormalizedRect | null>(null);

  const strokeRef = useRef<NormalizedPoint[] | null>(null);
  const promptEditorRef = useRef<AnnotationPromptEditorHandle>(null);
  const createStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<AnnotationDrag | null>(null);
  const { submitAnnotationEdit, isSubmitting } = useSubmitAnnotationEdit(editor);

  const microUsd = getAnnotationEditMicroUsd(modelId, naturalWidth, naturalHeight);

  useEffect(() => {
    const current = editor.getShape(shapeId);
    if (!current) return;
    editor.updateShape({
      id: current.id,
      type: current.type,
      meta: sanitizeSerializableMeta({
        ...current.meta,
        annotationDraft: { annotations, promptDoc, modelId },
      }),
    });
    requestCanvasSave();
  }, [editor, shapeId, annotations, promptDoc, modelId]);

  const undoAnnotation = useCallback(() => {
    const last = annotations.at(-1);
    if (!last || isSubmitting) return;
    if (last.kind === "stroke" && last.paths.length > 1) {
      setAnnotations((items) =>
        items.map((item) =>
          item.id === last.id ? { ...last, paths: last.paths.slice(0, -1) } : item,
        ),
      );
    } else {
      promptEditorRef.current?.removeAnnotation(last.id);
      setAnnotations((items) => items.filter((item) => item.id !== last.id));
      setSelectedId(null);
    }
  }, [annotations, isSubmitting]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-radix-popper-content-wrapper]")) return;
      if (target?.closest(".annotation-prompt-editor")) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        undoAnnotation();
        return;
      }
      if (event.key === "Backspace" || event.key === "Delete") {
        event.preventDefault();
        event.stopPropagation();
        if (!selectedId || isSubmitting) return;
        promptEditorRef.current?.removeAnnotation(selectedId);
        setAnnotations((items) => items.filter((item) => item.id !== selectedId));
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isSubmitting, selectedId, undoAnnotation]);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const delta = {
        x: (event.clientX - drag.startX) / screenBounds.w,
        y: (event.clientY - drag.startY) / screenBounds.h,
      };
      setAnnotations((items) =>
        items.map((item) => {
          if (item.id !== drag.annotation.id) return item;
          if (drag.mode === "move") return moveImageAnnotation(drag.annotation, delta);
          if (drag.annotation.kind !== "area") return item;
          return {
            ...drag.annotation,
            rect: resizeNormalizedRect(drag.annotation.rect, drag.mode, delta),
          };
        }),
      );
    };
    const handlePointerUp = () => {
      dragRef.current = null;
    };
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [screenBounds]);

  const addAnnotation = useCallback(
    (kind: "point" | "area", geometry: { x: number; y: number } | NormalizedRect) => {
      const annotation = createImageAnnotation(
        kind === "area"
          ? {
              id: createAnnotationId(kind),
              kind,
              geometry: geometry as NormalizedRect,
              existing: annotations,
            }
          : {
              id: createAnnotationId(kind),
              kind,
              geometry: geometry as { x: number; y: number },
              existing: annotations,
            },
      );
      setAnnotations((items) => [...items, annotation]);
      setSelectedId(annotation.id);
      promptEditorRef.current?.insertAnnotation(annotation);
    },
    [annotations],
  );

  const selectAnnotation = useCallback((annotation: ImageAnnotation) => {
    setSelectedId(annotation.id);
    if (!promptEditorRef.current?.focusAnnotation(annotation.id)) {
      promptEditorRef.current?.insertAnnotation(annotation);
    }
  }, []);

  const handleImagePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (isSubmitting || event.button !== 0) return;
    event.preventDefault();
    if (tool === "erase") return;
    if (tool === "stroke") {
      const point = normalizeImagePoint({ x: event.clientX, y: event.clientY }, screenBounds);
      strokeRef.current = [point];
      setDraftStroke([point]);
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (tool === "point") {
      addAnnotation(
        "point",
        normalizeImagePoint({ x: event.clientX, y: event.clientY }, screenBounds),
      );
      return;
    }
    createStartRef.current = { x: event.clientX, y: event.clientY };
    setDraftRect(normalizeDragRect(createStartRef.current, createStartRef.current, screenBounds));
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleImagePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (strokeRef.current) {
      const point = normalizeImagePoint({ x: event.clientX, y: event.clientY }, screenBounds);
      const previous = strokeRef.current.at(-1)!;
      if (
        Math.hypot(
          (point.x - previous.x) * screenBounds.w,
          (point.y - previous.y) * screenBounds.h,
        ) < 2
      ) {
        return;
      }
      strokeRef.current.push(point);
      setDraftStroke([...strokeRef.current]);
      return;
    }
    if (!createStartRef.current) return;
    setDraftRect(
      normalizeDragRect(
        createStartRef.current,
        { x: event.clientX, y: event.clientY },
        screenBounds,
      ),
    );
  };

  const finishAreaCreation = (event: React.PointerEvent<HTMLDivElement>) => {
    const path = strokeRef.current;
    if (path) {
      strokeRef.current = null;
      setDraftStroke([]);
      if (path.length < 2) return;
      const current = annotations.find((item) => item.id === selectedId && item.kind === "stroke");
      if (current?.kind === "stroke") {
        setAnnotations((items) =>
          items.map((item) =>
            item.id === current.id ? { ...current, paths: [...current.paths, path] } : item,
          ),
        );
      } else {
        const annotation = createImageAnnotation({
          id: createAnnotationId("stroke"),
          kind: "stroke",
          geometry: [path],
          existing: annotations,
        });
        setAnnotations((items) => [...items, annotation]);
        setSelectedId(annotation.id);
        promptEditorRef.current?.insertAnnotation(annotation, false);
      }
      return;
    }
    if (!createStartRef.current) return;
    const rect = normalizeDragRect(
      createStartRef.current,
      { x: event.clientX, y: event.clientY },
      screenBounds,
    );
    createStartRef.current = null;
    setDraftRect(null);
    if (rect.w >= 0.02 && rect.h >= 0.02) addAnnotation("area", rect);
  };

  const beginAnnotationDrag = (
    event: React.PointerEvent,
    annotation: ImageAnnotation,
    mode: AnnotationDrag["mode"],
  ) => {
    event.preventDefault();
    event.stopPropagation();
    if (isSubmitting) return;
    selectAnnotation(annotation);
    dragRef.current = { annotation, startX: event.clientX, startY: event.clientY, mode };
  };

  const removeAnnotation = (annotation: ImageAnnotation | undefined) => {
    if (!annotation) return;
    promptEditorRef.current?.removeAnnotation(annotation.id);
    setAnnotations((items) => items.filter((item) => item.id !== annotation.id));
    setSelectedId(null);
  };

  const handleEraseStrokePath = (annotation: ImageAnnotation, pathIndex: number) => {
    if (annotation.kind !== "stroke") return;
    if (annotation.paths.length === 1) {
      removeAnnotation(annotation);
      return;
    }
    setAnnotations((items) =>
      items.map((item) =>
        item.id === annotation.id
          ? { ...annotation, paths: annotation.paths.filter((_, i) => i !== pathIndex) }
          : item,
      ),
    );
  };

  const handleSubmit = async () => {
    if (!hasAnnotationEditInstructions(promptDoc, annotations) || isSubmitting) return;
    try {
      const submitted = await submitAnnotationEdit({
        projectId,
        modelId,
        sourceShape,
        originalImageUrl,
        annotations,
        promptDoc,
      });
      if (submitted) onClose({ restoreView: false });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("annotationEdit.failed"));
    }
  };

  const selectedAnnotation = annotations.find((item) => item.id === selectedId);
  const lastAnnotation = annotations.at(-1);
  const canSubmit = hasAnnotationEditInstructions(promptDoc, annotations) && !isSubmitting;
  const viewport = getEditingViewport(editor);
  const showCost = !env.VITE_SELF_HOST_MODE;

  return (
    <>
      <StudioAnnotateCanvasLayer
        screenBounds={screenBounds}
        tool={tool}
        annotations={annotations}
        selectedId={selectedId}
        draftStroke={draftStroke}
        draftRect={draftRect}
        isSubmitting={isSubmitting}
        onPointerDown={handleImagePointerDown}
        onPointerMove={handleImagePointerMove}
        onPointerUp={finishAreaCreation}
        onPointerCancel={() => {
          strokeRef.current = null;
          setDraftStroke([]);
          createStartRef.current = null;
          setDraftRect(null);
        }}
        onEraseStrokePath={handleEraseStrokePath}
        onBeginAnnotationDrag={beginAnnotationDrag}
      />

      <div
        className="pointer-events-auto absolute top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-1 rounded-2xl border border-border/80 bg-popover/95 p-1.5 shadow-lg backdrop-blur-xl"
        style={{ left: Math.max(viewport.x + 12, screenBounds.x - 62) }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {(
          [
            { id: "stroke", icon: PencilSimpleIcon, title: t("annotationEdit.drawTool") },
            { id: "erase", icon: EraserIcon, title: t("annotationEdit.eraseTool") },
            { id: "area", icon: RectangleDashedIcon, title: t("annotationEdit.areaTool") },
            { id: "point", icon: MapPinIcon, title: t("annotationEdit.pointTool") },
          ] as const
        ).map(({ id, icon: Icon, title }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tool === id}
            title={title}
            onClick={() => setTool(id)}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
              tool === id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4" />
          </button>
        ))}
        <div className="my-0.5 h-px w-6 bg-border" />
        <button
          type="button"
          disabled={!lastAnnotation || isSubmitting}
          title={t("annotationEdit.undo")}
          onClick={undoAnnotation}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
        >
          <ArrowCounterClockwiseIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={!selectedAnnotation || isSubmitting}
          title={t("annotationEdit.delete")}
          onClick={() => removeAnnotation(selectedAnnotation)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
        >
          <TrashIcon className="h-4 w-4" />
        </button>
      </div>

      <div
        className="pointer-events-auto absolute bottom-6 -translate-x-1/2 rounded-2xl border border-border/80 bg-popover/95 p-2.5 shadow-[0_18px_48px_rgba(0,0,0,0.42)] backdrop-blur-xl"
        style={{
          left: viewport.x + viewport.w / 2,
          width: Math.min(640, viewport.w - 24),
        }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="rounded-[10px] bg-muted/60 px-3.5 py-2.5 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.7)]">
          <AnnotationPromptEditor
            ref={promptEditorRef}
            initialContent={initialDraft?.promptDoc}
            placeholder={t("annotationEdit.placeholder")}
            onChange={(doc, text) => {
              setPromptDoc(doc);
              setPromptText(text);
            }}
            onSelectAnnotation={setSelectedId}
            onSubmit={() => void handleSubmit()}
          />
        </div>
        <div className="mt-2 flex items-center justify-between gap-3 pl-1 pr-1">
          <span className="truncate text-xs text-muted-foreground">
            {annotations.length > 0
              ? t("annotationEdit.annotationCount", { count: annotations.length })
              : t("annotationEdit.emptyHint")}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <AnnotationEditModelSelect
              value={modelId}
              disabled={isSubmitting}
              onChange={setModelId}
            />
            <button
              type="button"
              onClick={() => void handleSubmit()}
              aria-busy={isSubmitting}
              disabled={!canSubmit || !promptText.trim()}
              className="flex h-9 shrink-0 items-center gap-2 rounded-full bg-primary px-4 text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
            >
              {isSubmitting ? (
                <BerryOrbit className="size-3.5" />
              ) : showCost ? (
                <LightningIcon className="h-3.5 w-3.5 text-yellow-400" weight="fill" />
              ) : null}
              {showCost ? (
                <span className="text-xs font-medium tabular-nums">{costLabel(microUsd)}</span>
              ) : null}
              <span className="text-sm font-semibold">
                <PendingActionLabel
                  pending={isSubmitting}
                  label={t("annotationEdit.submit")}
                  pendingLabel={t("annotationEdit.submitting")}
                />
              </span>
              <ArrowRightIcon className={cn("size-4", isSubmitting && "invisible")} />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
