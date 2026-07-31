import type { Editor, TLShapeId } from "tldraw";
import type { ResizeCorner } from "./annotation-edit-types";

export interface AnnotationScreenBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const AREA_HANDLES: Array<{
  corner: ResizeCorner;
  className: string;
  cursor: string;
}> = [
  { corner: "top-left", className: "-left-1.5 -top-1.5", cursor: "nwse-resize" },
  { corner: "top-right", className: "-right-1.5 -top-1.5", cursor: "nesw-resize" },
  { corner: "bottom-right", className: "-bottom-1.5 -right-1.5", cursor: "nwse-resize" },
  { corner: "bottom-left", className: "-bottom-1.5 -left-1.5", cursor: "nesw-resize" },
];

export function getAnnotationScreenBounds(
  editor: Editor,
  shapeId: TLShapeId,
): AnnotationScreenBounds | null {
  const bounds = editor.getShapePageBounds(shapeId);
  if (!bounds) return null;
  const topLeft = editor.pageToScreen({ x: bounds.x, y: bounds.y });
  const bottomRight = editor.pageToScreen({ x: bounds.x + bounds.w, y: bounds.y + bounds.h });
  return {
    x: topLeft.x,
    y: topLeft.y,
    w: bottomRight.x - topLeft.x,
    h: bottomRight.y - topLeft.y,
  };
}

export function focusAnnotationShape(editor: Editor, shapeId: TLShapeId, duration = 0) {
  const bounds = editor.getShapePageBounds(shapeId);
  if (!bounds) return false;
  const margin = Math.max(bounds.w, bounds.h) * 0.22;
  editor.zoomToBounds(
    {
      x: bounds.x - margin,
      y: bounds.y - margin * 0.8,
      w: bounds.w + margin * 2,
      h: bounds.h + margin * 2.2,
    },
    duration > 0 ? { animation: { duration } } : undefined,
  );
  return true;
}
