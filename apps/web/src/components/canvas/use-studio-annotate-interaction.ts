import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { AnnotationScreenBounds } from "./annotation-edit-overlay-layout";
import type {
  AnnotationDrag,
  AnnotationKind,
  ImageAnnotation,
  NormalizedPoint,
  NormalizedRect,
} from "./annotation-edit-types";
import {
  createImageAnnotation,
  moveImageAnnotation,
  normalizeDragRect,
  normalizeImagePoint,
  resizeNormalizedRect,
} from "./annotation-edit-utils";
import type { AnnotationPromptEditorHandle } from "./annotation-prompt-editor";

function createAnnotationId(kind: AnnotationKind) {
  return `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

interface UseStudioAnnotateInteractionParams {
  isActive: boolean;
  isSubmitting: boolean;
  tool: AnnotationKind | "erase";
  screenBounds: AnnotationScreenBounds;
  annotations: ImageAnnotation[];
  setAnnotations: Dispatch<SetStateAction<ImageAnnotation[]>>;
  selectedId: string | null;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  promptEditorRef: MutableRefObject<AnnotationPromptEditorHandle | null>;
}

export function useStudioAnnotateInteraction({
  isActive,
  isSubmitting,
  tool,
  screenBounds,
  annotations,
  setAnnotations,
  selectedId,
  setSelectedId,
  promptEditorRef,
}: UseStudioAnnotateInteractionParams) {
  const [draftStroke, setDraftStroke] = useState<NormalizedPoint[]>([]);
  const [draftRect, setDraftRect] = useState<NormalizedRect | null>(null);
  const strokeRef = useRef<NormalizedPoint[] | null>(null);
  const createStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<AnnotationDrag | null>(null);

  useEffect(() => {
    if (!isActive) return;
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
  }, [isActive, screenBounds, setAnnotations]);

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
    [annotations, promptEditorRef, setAnnotations, setSelectedId],
  );

  const selectAnnotation = useCallback(
    (annotation: ImageAnnotation) => {
      setSelectedId(annotation.id);
      if (!promptEditorRef.current?.focusAnnotation(annotation.id)) {
        promptEditorRef.current?.insertAnnotation(annotation);
      }
    },
    [promptEditorRef, setSelectedId],
  );

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isActive || isSubmitting || event.button !== 0 || tool === "erase") return;
    event.preventDefault();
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

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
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

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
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

  const handlePointerCancel = () => {
    strokeRef.current = null;
    setDraftStroke([]);
    createStartRef.current = null;
    setDraftRect(null);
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

  return {
    draftStroke,
    draftRect,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    beginAnnotationDrag,
  };
}
