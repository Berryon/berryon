import type { Editor, TLShapeId } from "tldraw";

const FOCUS_ZOOM_MIN = 0.5;
const FOCUS_ZOOM_MAX = 1.5;

export function selectAndFocusCanvasShape(editor: Editor, shapeId: TLShapeId) {
  editor.run(() => {
    editor.select(shapeId);
    const bounds = editor.getShapePageBounds(shapeId);
    if (!bounds) return;
    const currentZoom = editor.getZoomLevel();
    editor.zoomToBounds(bounds, {
      targetZoom: Math.min(FOCUS_ZOOM_MAX, Math.max(FOCUS_ZOOM_MIN, currentZoom)),
      animation: { duration: 220 },
    });
  });
  editor.focus();
}
