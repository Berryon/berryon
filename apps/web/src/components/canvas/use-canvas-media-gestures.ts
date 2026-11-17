import { useLayoutEffect, useRef } from "react";
import { type TLShapeId, useEditor } from "tldraw";
import { useCanvasMediaPreview } from "./canvas-media-preview";
import { getCanvasMediaTarget } from "./canvas-media-target";
import { canOpenMediaPreview, usesNativeImageEditing } from "./media-interaction-policy";

const interactive =
  "button, input, select, textarea, a, [role=button], [role=slider], [role=toolbar], [contenteditable], [data-media-label]";

/** Remember the hit before tldraw captures the pointer on .tl-canvas. */
export function useCanvasMediaGestures() {
  const editor = useEditor();
  const media = useCanvasMediaPreview();
  const latest = useRef(media);
  latest.current = media;
  useLayoutEffect(() => {
    const container = editor.getContainer();
    let gesture: {
      shapeId: TLShapeId;
      pointerType: string;
      enteringGroup: boolean;
      interactiveTarget: boolean;
      x: number;
      y: number;
      moved: boolean;
      time: number;
    } | null = null;
    const pointerDown = (event: PointerEvent) => {
      const previous = gesture;
      gesture = null;
      if (!(event.target instanceof Element)) return;
      const shapeId = event.target
        .closest("[data-shape-id]")
        ?.getAttribute("data-shape-id") as TLShapeId | null;
      const shape = shapeId && editor.getShape(shapeId);
      if (
        !shape ||
        (shape.type !== "image" && shape.type !== "video") ||
        usesNativeImageEditing(shape.meta)
      )
        return;
      const continuesClick =
        previous?.shapeId === shape.id &&
        !previous.moved &&
        event.timeStamp - previous.time <= 500 &&
        Math.hypot(event.clientX - previous.x, event.clientY - previous.y) <= 5;
      gesture = {
        shapeId: shape.id,
        pointerType: event.pointerType,
        enteringGroup:
          Boolean(continuesClick && previous.enteringGroup) ||
          editor.getOutermostSelectableShape(shape)?.id !== shape.id,
        interactiveTarget: Boolean(event.target.closest(interactive)),
        x: event.clientX,
        y: event.clientY,
        moved: false,
        time: event.timeStamp,
      };
    };
    const pointerMove = (event: PointerEvent) => {
      if (
        gesture &&
        event.buttons &&
        Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 5
      )
        gesture.moved = true;
    };
    const doubleClick = (event: MouseEvent) => {
      const clicked = gesture;
      gesture = null;
      if (!clicked || clicked.moved || event.defaultPrevented) return;
      const target = getCanvasMediaTarget(editor, clicked.shapeId);
      if (
        !target ||
        !canOpenMediaPreview({
          ...clicked,
          editing: Boolean(
            latest.current?.editing ||
              editor.getEditingShapeId() ||
              editor.getCroppingShapeId() ||
              editor.getCurrentToolId() !== "select",
          ),
          ready: true,
        })
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      latest.current?.openPreview(target);
    };
    container.addEventListener("pointerdown", pointerDown, true);
    container.addEventListener("pointermove", pointerMove, true);
    container.addEventListener("dblclick", doubleClick);
    return () => {
      container.removeEventListener("pointerdown", pointerDown, true);
      container.removeEventListener("pointermove", pointerMove, true);
      container.removeEventListener("dblclick", doubleClick);
    };
  }, [editor]);
}
