import type { LayerizeResultLayer } from "../components/marketing/layerize-tool-types";

export function getPreviewBounds(layer: LayerizeResultLayer) {
  if (layer.layoutBounds && layer.canvasSize) {
    return {
      x: layer.layoutBounds.x / layer.canvasSize.width,
      y: layer.layoutBounds.y / layer.canvasSize.height,
      w: layer.layoutBounds.width / layer.canvasSize.width,
      h: layer.layoutBounds.height / layer.canvasSize.height,
    };
  }
  return layer.bbox ?? { x: 0, y: 0, w: 1, h: 1 };
}

export function movePreviewLayerGeometry(layer: LayerizeResultLayer, dx: number, dy: number) {
  const bounds = getPreviewBounds(layer);
  const next = movePreviewLayer(bounds, dx, dy);
  if (layer.layoutBounds && layer.canvasSize) {
    return {
      layoutBounds: {
        ...layer.layoutBounds,
        x: next.x * layer.canvasSize.width,
        y: next.y * layer.canvasSize.height,
      },
    };
  }
  return { bbox: { ...bounds, ...next } };
}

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
