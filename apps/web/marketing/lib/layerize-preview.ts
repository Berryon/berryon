import type { LayerizeResultLayer } from "../components/marketing/layerize-tool-types";

export function movePreviewLayer(
  bounds: NonNullable<LayerizeResultLayer["bbox"]>,
  dx: number,
  dy: number,
) {
  // Keep part of the layer reachable inside the preview after dragging.
  return {
    x: Math.max(-bounds.w + Math.min(bounds.w, 0.05), Math.min(0.95, bounds.x + dx)),
    y: Math.max(-bounds.h + Math.min(bounds.h, 0.05), Math.min(0.95, bounds.y + dy)),
  };
}
