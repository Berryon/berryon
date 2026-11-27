import type { Editor, TLShapeId } from "tldraw";
import { getAgentPanelInset, useAgentStore } from "@/stores/use-agent-store";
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

export function getEditingViewport(editor: Editor) {
  const viewport = editor.getViewportScreenBounds();
  const { isOpen, agentPanelWidth } = useAgentStore.getState();
  const inset = getAgentPanelInset(isOpen, agentPanelWidth, viewport.w);
  const w = Math.max(240, viewport.w - inset);
  // The Agent panel docks on the left, so the free area starts where it ends.
  const left = Math.min(inset, viewport.w - w);
  return { ...viewport, x: viewport.x + left, w, insetLeft: left };
}

export function focusAnnotationShape(editor: Editor, shapeId: TLShapeId, duration = 0) {
  const bounds = editor.getShapePageBounds(shapeId);
  if (!bounds) return false;
  const viewport = getEditingViewport(editor);
  const zoom = Math.min(
    1.5,
    Math.max(
      0.05,
      Math.min(
        Math.max(100, viewport.w - 48) / bounds.w,
        Math.max(100, viewport.h - 384) / bounds.h,
      ),
    ),
  );
  editor.setCamera(
    {
      x: (viewport.insetLeft + viewport.w / 2) / zoom - (bounds.x + bounds.w / 2),
      y: (142 + Math.max(100, viewport.h - 384) / 2) / zoom - (bounds.y + bounds.h / 2),
      z: zoom,
    },
    duration > 0 ? { animation: { duration } } : undefined,
  );
  return true;
}
