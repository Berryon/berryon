import {
  ArrowCounterClockwiseIcon,
  ArrowRightIcon,
  CheckIcon,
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
import { useCostLabel } from "@/lib/billing-display";
import { requestCanvasSave } from "@/lib/canvas-events";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { cn } from "@/lib/utils";
import { readAnnotationDraft } from "./annotation-edit-draft";
import { AnnotationEditModelSelect } from "./annotation-edit-model-select";
import {
  type AnnotationScreenBounds,
  AREA_HANDLES,
  getAnnotationScreenBounds,
  getEditingViewport,
} from "./annotation-edit-overlay-layout";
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
import { useResponsiveAnnotationFocus } from "./use-responsive-annotation-focus";
import { useSubmitAnnotationEdit } from "./use-submit-annotation-edit";

interface ImageAnnotationEditOverlayProps {
  projectId: string;
  shapeId: TLShapeId;
  onClose: (options?: { restoreView?: boolean }) => void;
}

const EMPTY_DOC: AnnotationPromptNode = { type: "doc", content: [{ type: "paragraph" }] };
function createAnnotationId(kind: AnnotationKind) {
  return `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function ImageAnnotationEditOverlay({
  projectId,
  shapeId,
  onClose,
}: ImageAnnotationEditOverlayProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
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
  const strokeRef = useRef<NormalizedPoint[] | null>(null);
  const [draftRect, setDraftRect] = useState<NormalizedRect | null>(null);
  const [screenBounds, setScreenBounds] = useState<AnnotationScreenBounds | null>(() =>
    getAnnotationScreenBounds(editor, shapeId),
  );
  const promptEditorRef = useRef<AnnotationPromptEditorHandle>(null);
  const createStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<AnnotationDrag | null>(null);
  const { submitAnnotationEdit, isSubmitting } = useSubmitAnnotationEdit(editor);

  const shape = editor.getShape(shapeId);
  const sourceShape = shape?.type === "image" ? (shape as TLImageShape) : null;
  const asset = sourceShape?.props.assetId ? editor.getAsset(sourceShape.props.assetId) : null;
  const originalImageUrl = asset?.type === "image" ? asset.props.src : null;
  const sourceWidth =
    asset?.type === "image" && asset.props.w ? asset.props.w : sourceShape?.props.w;
  const sourceHeight =
    asset?.type === "image" && asset.props.h ? asset.props.h : sourceShape?.props.h;
  const microUsd = getAnnotationEditMicroUsd(modelId, sourceWidth ?? 1, sourceHeight ?? 1);
  const costLabel = useCostLabel();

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

  useEffect(() => {
    const refreshBounds = () => {
      const next = getAnnotationScreenBounds(editor, shapeId);
      setScreenBounds(next);
      if (!next || !editor.getShape(shapeId)) onClose();
    };
    refreshBounds();
    const dispose = editor.store.listen(refreshBounds);
    window.addEventListener("resize", refreshBounds);
    return () => {
      dispose();
      window.removeEventListener("resize", refreshBounds);
    };
  }, [editor, onClose, shapeId]);

  useResponsiveAnnotationFocus(editor, shapeId);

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
      if (event.key === "Escape" && !isSubmitting) {
        event.preventDefault();
        event.stopPropagation();
        onClose({ restoreView: true });
        return;
      }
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
  }, [isSubmitting, onClose, selectedId, undoAnnotation]);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || !screenBounds) return;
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
    if (!screenBounds || isSubmitting) return;
    if (event.button !== 0) return;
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
    if (!screenBounds) return;
    if (strokeRef.current) {
      const point = normalizeImagePoint({ x: event.clientX, y: event.clientY }, screenBounds);
      const previous = strokeRef.current.at(-1)!;
      if (
        Math.hypot(
          (point.x - previous.x) * screenBounds.w,
          (point.y - previous.y) * screenBounds.h,
        ) < 2
      )
        return;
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
    if (!screenBounds || !createStartRef.current) return;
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
    dragRef.current = {
      annotation,
      startX: event.clientX,
      startY: event.clientY,
      mode,
    };
  };

  const removeAnnotation = (annotation: ImageAnnotation | undefined) => {
    if (!annotation) return;
    promptEditorRef.current?.removeAnnotation(annotation.id);
    setAnnotations((items) => items.filter((item) => item.id !== annotation.id));
    setSelectedId(null);
  };

  const handleSubmit = async () => {
    if (
      !sourceShape ||
      !originalImageUrl ||
      !hasAnnotationEditInstructions(promptDoc, annotations) ||
      isSubmitting
    ) {
      return;
    }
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

  if (!screenBounds || !sourceShape || !originalImageUrl) return null;

  const selectedAnnotation = annotations.find((item) => item.id === selectedId);
  const lastAnnotation = annotations.at(-1);
  const canSubmit = hasAnnotationEditInstructions(promptDoc, annotations) && !isSubmitting;
  const markerStyle = {
    left: screenBounds.x,
    top: screenBounds.y,
    width: screenBounds.w,
    height: screenBounds.h,
  };

  return (
    <div
      style={{ overscrollBehavior: "contain" }}
      onPointerDown={(event) => event.stopPropagation()}
      className="pointer-events-none fixed inset-0 z-120 overflow-hidden"
      onWheel={(event) => {
        if (Math.abs(event.deltaX) > 0) event.preventDefault();
      }}
    >
      <div
        className="pointer-events-auto absolute inset-x-0 top-0 bg-background/80 backdrop-blur-[2px]"
        style={{ height: Math.max(0, screenBounds.y) }}
      />
      <div
        className="pointer-events-auto absolute inset-x-0 bottom-0 bg-background/80 backdrop-blur-[2px]"
        style={{ top: screenBounds.y + screenBounds.h }}
      />
      <div
        className="pointer-events-auto absolute left-0 bg-background/80 backdrop-blur-[2px]"
        style={{ top: screenBounds.y, width: Math.max(0, screenBounds.x), height: screenBounds.h }}
      />
      <div
        className="pointer-events-auto absolute right-0 bg-background/80 backdrop-blur-[2px]"
        style={{
          top: screenBounds.y,
          left: screenBounds.x + screenBounds.w,
          height: screenBounds.h,
        }}
      />

      <div
        className="pointer-events-auto absolute touch-none overflow-hidden rounded-xl border border-border/80 shadow-[0_24px_70px_rgba(0,0,0,0.45)]"
        style={markerStyle}
        onPointerDown={handleImagePointerDown}
        onPointerMove={handleImagePointerMove}
        onPointerUp={finishAreaCreation}
        onPointerCancel={() => {
          strokeRef.current = null;
          setDraftStroke([]);
          createStartRef.current = null;
          setDraftRect(null);
        }}
      >
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {annotations
            .filter((item) => item.kind === "stroke")
            .map((annotation) =>
              annotation.paths.map((path, index) => (
                <polyline
                  // biome-ignore lint/suspicious/noArrayIndexKey: Stateless SVG paths have no component state to preserve.
                  key={`${annotation.id}-${index}`}
                  points={path.map((p) => `${p.x * 1000},${p.y * 1000}`).join(" ")}
                  fill="none"
                  stroke={annotation.color}
                  strokeWidth={4}
                  vectorEffect="non-scaling-stroke"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{
                    pointerEvents: tool === "erase" ? "stroke" : "none",
                    cursor: "crosshair",
                  }}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    if (isSubmitting) return;
                    if (annotation.paths.length === 1) removeAnnotation(annotation);
                    else
                      setAnnotations((items) =>
                        items.map((item) =>
                          item.id === annotation.id
                            ? {
                                ...annotation,
                                paths: annotation.paths.filter((_, i) => i !== index),
                              }
                            : item,
                        ),
                      );
                  }}
                />
              )),
            )}
          <polyline
            points={draftStroke.map((p) => `${p.x * 1000},${p.y * 1000}`).join(" ")}
            fill="none"
            stroke={annotations.find((item) => item.id === selectedId)?.color ?? "#8b5cf6"}
            strokeWidth={4}
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {annotations.map((annotation) => {
          if (annotation.kind === "stroke") return null;
          const selected = annotation.id === selectedId;
          if (annotation.kind === "point") {
            return (
              <button
                key={annotation.id}
                type="button"
                className="absolute z-20 h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background shadow-[0_4px_14px_rgba(0,0,0,0.5)] transition-transform hover:scale-110"
                style={{
                  pointerEvents: tool === "stroke" ? "none" : "auto",
                  left: `${annotation.point.x * 100}%`,
                  top: `${annotation.point.y * 100}%`,
                  backgroundColor: annotation.color,
                  outline: selected ? `3px solid ${annotation.color}` : "none",
                  outlineOffset: 3,
                }}
                title={annotation.label}
                onPointerDown={(event) => beginAnnotationDrag(event, annotation, "move")}
              >
                <span className="sr-only">{annotation.label}</span>
              </button>
            );
          }
          return (
            <div
              key={annotation.id}
              className="absolute z-10 cursor-move border-2"
              style={{
                pointerEvents: tool === "stroke" ? "none" : "auto",
                left: `${annotation.rect.x * 100}%`,
                top: `${annotation.rect.y * 100}%`,
                width: `${annotation.rect.w * 100}%`,
                height: `${annotation.rect.h * 100}%`,
                borderColor: annotation.color,
                backgroundColor: `${annotation.color}18`,
                boxShadow: selected ? `0 0 0 2px ${annotation.color}55` : "none",
              }}
              onPointerDown={(event) => beginAnnotationDrag(event, annotation, "move")}
            >
              <span
                className="pointer-events-none absolute -top-6 left-0 whitespace-nowrap rounded-[5px] bg-background/95 px-1.5 py-0.5 text-[11px] font-semibold shadow-xs"
                style={{ color: annotation.color }}
              >
                {annotation.label}
              </span>
              {selected
                ? AREA_HANDLES.map((handle) => (
                    <button
                      key={handle.corner}
                      type="button"
                      aria-label={t("annotationEdit.resizeHandle", { label: annotation.label })}
                      className={`absolute h-3 w-3 rounded-full border border-background shadow-xs ${handle.className}`}
                      style={{ backgroundColor: annotation.color, cursor: handle.cursor }}
                      onPointerDown={(event) =>
                        beginAnnotationDrag(event, annotation, handle.corner)
                      }
                    />
                  ))
                : null}
            </div>
          );
        })}
        {draftRect ? (
          <div
            className="pointer-events-none absolute border-2 border-dashed border-primary bg-primary/8"
            style={{
              left: `${draftRect.x * 100}%`,
              top: `${draftRect.y * 100}%`,
              width: `${draftRect.w * 100}%`,
              height: `${draftRect.h * 100}%`,
            }}
          />
        ) : null}
      </div>

      <div
        className="pointer-events-auto absolute left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-[12px] border border-border/80 bg-popover/95 p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.38)] backdrop-blur-xl"
        style={{
          top: Math.max(12, screenBounds.y - 54),
          left: getEditingViewport(editor).x + getEditingViewport(editor).w / 2,
        }}
      >
        <span className="px-2 text-xs text-muted-foreground max-sm:hidden">
          {t("annotationEdit.editing")}
        </span>
        <button
          type="button"
          aria-pressed={tool === "stroke"}
          title={t("annotationEdit.drawTool")}
          onClick={() => setTool("stroke")}
          className={`flex h-8 w-8 items-center justify-center rounded-lg ${tool === "stroke" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}
        >
          <PencilSimpleIcon />
        </button>
        <button
          type="button"
          aria-pressed={tool === "erase"}
          title={t("annotationEdit.eraseTool")}
          onClick={() => setTool("erase")}
          className={`flex h-8 w-8 items-center justify-center rounded-lg ${tool === "erase" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}
        >
          <EraserIcon />
        </button>
        <button
          type="button"
          aria-pressed={tool === "area"}
          title={t("annotationEdit.areaTool")}
          onClick={() => setTool("area")}
          className={`flex h-8 w-8 items-center justify-center rounded-[8px] transition-colors ${tool === "area" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
        >
          <RectangleDashedIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-pressed={tool === "point"}
          title={t("annotationEdit.pointTool")}
          onClick={() => setTool("point")}
          className={`flex h-8 w-8 items-center justify-center rounded-[8px] transition-colors ${tool === "point" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
        >
          <MapPinIcon className="h-4 w-4" />
        </button>
        <div className="mx-1 h-5 w-px bg-border" />
        {selectedAnnotation ? (
          <span
            className="max-w-[120px] max-sm:hidden truncate px-1.5 text-xs font-medium"
            style={{ color: selectedAnnotation.color }}
          >
            {selectedAnnotation.label}
          </span>
        ) : null}
        <button
          type="button"
          disabled={!lastAnnotation || isSubmitting}
          title={t("annotationEdit.undo")}
          onClick={undoAnnotation}
          className="flex h-8 w-8 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
        >
          <ArrowCounterClockwiseIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={!selectedAnnotation || isSubmitting}
          title={t("annotationEdit.delete")}
          onClick={() => removeAnnotation(selectedAnnotation)}
          className="flex h-8 w-8 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
        >
          <TrashIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={isSubmitting}
          title={t("annotationEdit.cancel")}
          aria-label={t("sketchBoard.done")}
          onClick={() => onClose({ restoreView: true })}
          className="flex h-8 gap-1 px-2 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
        >
          <CheckIcon className="h-4 w-4" />
          <span className="text-xs">{t("sketchBoard.done")}</span>
        </button>
      </div>

      <div
        className="pointer-events-auto absolute bottom-16 -translate-x-1/2 rounded-xl border border-border bg-popover p-2.5 shadow-lg"
        style={{
          left: getEditingViewport(editor).x + getEditingViewport(editor).w / 2,
          width: Math.min(640, getEditingViewport(editor).w - 24),
        }}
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
        <div className="mt-2 flex items-center justify-between gap-3 pl-1 pr-11 sm:pr-1">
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
              ) : (
                <LightningIcon className="h-3.5 w-3.5 text-yellow-400" weight="fill" />
              )}
              <span className="text-xs font-medium tabular-nums">{costLabel(microUsd)}</span>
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
    </div>
  );
}
