import { type TLShapeId, useEditor, useValue } from "tldraw";
import { getMediaControlsLayout } from "./media-interaction-policy";

export type MediaControlsLayout = ReturnType<typeof getMediaControlsLayout>;

/**
 * Returns ONLY the coarse primitive layout bucket ("full" | "compact" | "toolbar") so
 * tldraw's `useValue` (Object.is equality) triggers ZERO React re-renders during continuous
 * panning and zooming. Continuous zoom scaling is driven purely by CSS `var(--canvas-inv-zoom)`.
 */
export function useMediaControlsLayoutMode(shapeId: TLShapeId): MediaControlsLayout {
  const editor = useEditor();
  return useValue("media screen layout mode", () => {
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
    return getMediaControlsLayout({
      visibleWidth,
      visibleHeight,
      coarsePointer: editor.getInstanceState().isCoarsePointer,
    });
  }, [editor, shapeId]);
}

export function useMediaControlsLayout(shapeId: TLShapeId) {
  const layout = useMediaControlsLayoutMode(shapeId);
  return { layout };
}
