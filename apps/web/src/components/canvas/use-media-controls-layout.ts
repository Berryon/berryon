import { type TLShapeId, useEditor, useValue } from "tldraw";
import { getMediaControlsLayout } from "./media-interaction-policy";

export function useMediaControlsLayout(shapeId: TLShapeId) {
  const editor = useEditor();
  return useValue("media screen layout", () => {
    const zoom = editor.getZoomLevel();
    const bounds = editor.getShapePageBounds(shapeId);
    const viewport = editor.getViewportScreenBounds();
    const point = bounds ? editor.pageToScreen(bounds) : { x: 0, y: 0 };
    const visibleWidth = bounds
      ? Math.max(
          0,
          Math.min(point.x + bounds.w * zoom, viewport.x + viewport.w) -
            Math.max(point.x, viewport.x),
        )
      : 0;
    const visibleHeight = bounds
      ? Math.max(
          0,
          Math.min(point.y + bounds.h * zoom, viewport.y + viewport.h) -
            Math.max(point.y, viewport.y),
        )
      : 0;
    return {
      scale: 1 / zoom,
      layout: getMediaControlsLayout({
        visibleWidth,
        visibleHeight,
        coarsePointer: editor.getInstanceState().isCoarsePointer,
      }),
    };
  }, [editor, shapeId]);
}
