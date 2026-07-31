import {
  ArrowCounterClockwiseIcon,
  ArrowRightIcon,
  LightningIcon,
  MapPinIcon,
  RectangleDashedIcon,
  SpinnerGapIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLImageShape, type TLShapeId, useEditor } from "tldraw";
import { AnnotationEditModelSelect } from "./annotation-edit-model-select";
import {
  AREA_HANDLES,
  type AnnotationScreenBounds,
  getAnnotationScreenBounds,
} from "./annotation-edit-overlay-layout";
import type {
  AnnotationDrag,
  AnnotationKind,
  AnnotationPromptNode,
  ImageAnnotation,
  NormalizedRect,
} from "./annotation-edit-types";
import {
  type AnnotationEditModelId,
  DEFAULT_ANNOTATION_EDIT_MODEL_ID,
  createImageAnnotation,
  getAnnotationEditCredits,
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
  const [tool, setTool] = useState<AnnotationKind>("area");
  const [annotations, setAnnotations] = useState<ImageAnnotation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [promptDoc, setPromptDoc] = useState<AnnotationPromptNode>(EMPTY_DOC);
  const [promptText, setPromptText] = useState("");
  const [modelId, setModelId] = useState<AnnotationEditModelId>(DEFAULT_ANNOTATION_EDIT_MODEL_ID);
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
  const credits = getAnnotationEditCredits(modelId, sourceWidth ?? 1, sourceHeight ?? 1);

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

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) onClose({ restoreView: true });
      if ((event.key === "Backspace" || event.key === "Delete") && selectedId) {
        const target = event.target as HTMLElement | null;
        if (target?.closest(".annotation-prompt-editor")) return;
        event.preventDefault();
        promptEditorRef.current?.removeAnnotation(selectedId);
        setAnnotations((items) => items.filter((item) => item.id !== selectedId));
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, onClose, selectedId]);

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
    (kind: AnnotationKind, geometry: { x: number; y: number } | NormalizedRect) => {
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
    event.preventDefault();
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
    if (!screenBounds || !createStartRef.current) return;
    setDraftRect(
      normalizeDragRect(
        createStartRef.current,
        { x: event.clientX, y: event.clientY },
        screenBounds,
      ),
    );
  };

  const finishAreaCreation = (event: React.PointerEvent<HTMLDivElement>) => {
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
      className="pointer-events-none fixed inset-0 z-[120] overflow-hidden"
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
        className="pointer-events-auto absolute overflow-hidden rounded-xl border border-border/80 shadow-[0_24px_70px_rgba(0,0,0,0.45)]"
        style={markerStyle}
        onPointerDown={handleImagePointerDown}
        onPointerMove={handleImagePointerMove}
        onPointerUp={finishAreaCreation}
        onPointerCancel={finishAreaCreation}
      >
        {annotations.map((annotation) => {
          const selected = annotation.id === selectedId;
          if (annotation.kind === "point") {
            return (
              <button
                key={annotation.id}
                type="button"
                className="absolute z-20 h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background shadow-[0_4px_14px_rgba(0,0,0,0.5)] transition-transform hover:scale-110"
                style={{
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
                className="pointer-events-none absolute -top-6 left-0 whitespace-nowrap rounded-[5px] bg-background/95 px-1.5 py-0.5 text-[11px] font-semibold shadow-sm"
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
                      className={`absolute h-3 w-3 rounded-full border border-background shadow-sm ${handle.className}`}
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
            className="pointer-events-none absolute border-2 border-dashed border-primary bg-primary/[0.08]"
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
        style={{ top: Math.max(12, screenBounds.y - 54) }}
      >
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
            className="max-w-[120px] truncate px-1.5 text-xs font-medium"
            style={{ color: selectedAnnotation.color }}
          >
            {selectedAnnotation.label}
          </span>
        ) : null}
        <button
          type="button"
          disabled={!lastAnnotation || isSubmitting}
          title={t("annotationEdit.undo")}
          onClick={() => removeAnnotation(lastAnnotation)}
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
          onClick={() => onClose({ restoreView: true })}
          className="flex h-8 w-8 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
        >
          <XIcon className="h-4 w-4" />
        </button>
      </div>

      <div className="pointer-events-auto absolute bottom-4 left-1/2 w-[min(720px,calc(100vw-24px))] -translate-x-1/2 rounded-[14px] border border-border/80 bg-popover/95 p-2.5 shadow-[0_24px_70px_rgba(0,0,0,0.5)] backdrop-blur-xl">
        <div className="rounded-[10px] bg-muted/60 px-3.5 py-2.5 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.7)]">
          <AnnotationPromptEditor
            ref={promptEditorRef}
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
              disabled={!canSubmit || !promptText.trim()}
              className="flex h-9 shrink-0 items-center gap-2 rounded-full bg-primary px-4 text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
            >
              {isSubmitting ? (
                <SpinnerGapIcon className="h-4 w-4 animate-spin" />
              ) : (
                <LightningIcon className="h-3.5 w-3.5 text-yellow-400" weight="fill" />
              )}
              <span className="text-xs font-medium">{credits}</span>
              <span className="text-sm font-semibold">
                {isSubmitting ? t("annotationEdit.submitting") : t("annotationEdit.submit")}
              </span>
              {!isSubmitting ? <ArrowRightIcon className="h-4 w-4" /> : null}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
