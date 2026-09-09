import { useCallback, useEffect, useRef, useState } from "react";
import { type TLShapeId, useEditor, useValue } from "tldraw";
import { requestCanvasSave } from "@/lib/canvas-events";
import { isSketchBoard, SKETCH_EDIT_EVENT } from "@/lib/sketch-board";
import { useAgentStore } from "@/stores/use-agent-store";
import { focusAnnotationShape, getAnnotationScreenBounds } from "./annotation-edit-overlay-layout";

export function useSketchEditSession(onEditingChange: (editing: boolean) => void) {
  const editor = useEditor();
  const [activeId, setActiveId] = useState<TLShapeId | null>(null);
  const restoreBounds = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const selectedBoard = useValue("selected sketch", () => {
    const shapes = editor.getSelectedShapes();
    if (shapes.length !== 1) return undefined;
    return [shapes[0], ...editor.getShapeAncestors(shapes[0])].find(isSketchBoard);
  }, [editor]);
  const board = useValue(
    "editing sketch",
    () => (activeId ? editor.getShape(activeId) : undefined),
    [editor, activeId],
  );
  const screenBounds = useValue("sketch screen bounds", () => {
    const id = activeId ?? selectedBoard?.id;
    return id ? getAnnotationScreenBounds(editor, id) : null;
  }, [editor, activeId, selectedBoard]);

  const startEditing = useCallback(
    (id: TLShapeId) => {
      if (!isSketchBoard(editor.getShape(id))) return;
      const viewport = editor.getViewportPageBounds();
      restoreBounds.current ??= { x: viewport.x, y: viewport.y, w: viewport.w, h: viewport.h };
      editor.complete();
      editor.setEditingShape(null);
      editor.selectNone();
      editor.markHistoryStoppingPoint("edit-sketch");
      setActiveId(id);
      focusAnnotationShape(editor, id, 180);
      editor.setCurrentTool("draw");
      editor.focus();
    },
    [editor],
  );

  const finishEditing = useCallback(() => {
    editor.complete();
    editor.setCurrentTool("select");
    if (activeId && editor.getShape(activeId)) editor.select(activeId);
    if (restoreBounds.current)
      editor.zoomToBounds(restoreBounds.current, { animation: { duration: 180 }, inset: 0 });
    restoreBounds.current = null;
    setActiveId(null);
    requestCanvasSave();
  }, [editor, activeId]);

  useEffect(() => {
    onEditingChange(Boolean(activeId));
    return () => onEditingChange(false);
  }, [activeId, onEditingChange]);

  useEffect(() => {
    const begin = (event: Event) => startEditing((event as CustomEvent<TLShapeId>).detail);
    window.addEventListener(SKETCH_EDIT_EVENT, begin);
    const container = editor.getContainer();
    const onDoubleClick = (event: MouseEvent) => {
      if (activeId || (event.target as HTMLElement)?.closest("button, input, textarea")) return;
      const point = editor.screenToPage({ x: event.clientX, y: event.clientY });
      const target = editor
        .getCurrentPageShapesSorted()
        .filter(isSketchBoard)
        .reverse()
        .find((shape) => editor.getShapePageBounds(shape.id)?.containsPoint(point));
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      startEditing(target.id);
    };
    container.addEventListener("dblclick", onDoubleClick, true);
    return () => {
      container.removeEventListener("dblclick", onDoubleClick, true);
      window.removeEventListener(SKETCH_EDIT_EVENT, begin);
    };
  }, [editor, startEditing, activeId]);

  useEffect(() => {
    if (!activeId) return;
    const releaseDeleteGuard = editor.sideEffects.registerBeforeDeleteHandler("shape", (shape) => {
      if (
        shape.id === activeId ||
        !editor.getShapeAncestors(shape).some((parent) => parent.id === activeId)
      )
        return false;
    });
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "a" &&
        !target?.closest("input, textarea, [contenteditable=true]")
      ) {
        event.preventDefault();
        event.stopPropagation();
        editor.select(
          ...[...editor.getShapeAndDescendantIds([activeId])].filter((id) => id !== activeId),
        );
        return;
      }
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if ((event.target as HTMLElement)?.closest("[data-radix-popper-content-wrapper]")) return;
      event.preventDefault();
      event.stopPropagation();
      finishEditing();
    };
    const observer = new ResizeObserver(() => focusAnnotationShape(editor, activeId));
    observer.observe(editor.getContainer());
    const unsubscribe = useAgentStore.subscribe((state, previous) => {
      if (state.isOpen !== previous.isOpen || state.agentPanelWidth !== previous.agentPanelWidth)
        focusAnnotationShape(editor, activeId);
    });
    window.addEventListener("keydown", onKey, true);
    return () => {
      releaseDeleteGuard();
      observer.disconnect();
      unsubscribe();
      window.removeEventListener("keydown", onKey, true);
    };
  }, [editor, activeId, finishEditing]);

  useEffect(() => {
    if (activeId && !isSketchBoard(board)) finishEditing();
  }, [activeId, board, finishEditing]);

  useEffect(
    () => () => {
      editor.setCurrentTool("select");
    },
    [editor],
  );
  return {
    board,
    selectedBoard,
    screenBounds,
    editing: Boolean(activeId),
    startEditing,
    finishEditing,
  };
}
