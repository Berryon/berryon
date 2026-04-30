import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import type { DecomposedLayer } from "@repo/shared";
import { AssetRecordType, type Editor, type TLShapeId, createShapeId } from "tldraw";

/**
 * Order returned by the API is already [background, subject-1, ...], but
 * callers may receive them out of order due to parallel R2 uploads.
 * Sort defensively: background first, then subjects by ascending index
 * so the last-created shape (highest index) ends up on top in tldraw z-order.
 */
export function sortLayersForCreation(layers: DecomposedLayer[]): DecomposedLayer[] {
  return [...layers].sort((a, b) => {
    if (a.type === "background" && b.type !== "background") return -1;
    if (b.type === "background" && a.type !== "background") return 1;
    return a.index - b.index;
  });
}

/**
 * Returns the subject layer that should be selected after decomposition.
 * The top subject is the one with the highest index (created last, sits on top).
 */
export function pickTopSubjectLayer(layers: DecomposedLayer[]): DecomposedLayer | null {
  const subjects = layers.filter((l) => l.type === "subject");
  if (subjects.length === 0) return null;
  return subjects.reduce((top, cur) => (cur.index > top.index ? cur : top));
}

/**
 * Create a tldraw image asset + shape for a single decomposed layer.
 *
 * Each layer is placed at its bbox within the source shape's rectangle.
 * Background covers the full rectangle (bbox = 0,0,1,1). Subject layers
 * are pre-cropped server-side to their tight bbox, so the shape w/h
 * is bbox.w * sourceW / bbox.h * sourceH.
 *
 * Background is the only layer that's still a webp from Qwen; subject
 * layers come back as PNGs because we re-encode after alpha crop.
 *
 * Returns the created shape id so callers can track ordering / selection.
 */
export function createDecomposedLayerShape(
  editor: Editor,
  layer: DecomposedLayer,
  pos: { x: number; y: number },
  sourceW: number,
  sourceH: number,
  decompositionSourceId: string,
): TLShapeId {
  const layerW = Math.max(1, Math.round(layer.bbox.w * sourceW));
  const layerH = Math.max(1, Math.round(layer.bbox.h * sourceH));
  const layerX = pos.x + layer.bbox.x * sourceW;
  const layerY = pos.y + layer.bbox.y * sourceH;

  const isBackground = layer.type === "background";
  const mimeType = isBackground ? "image/webp" : "image/png";
  const ext = isBackground ? "webp" : "png";

  const assetId = AssetRecordType.createId();
  editor.createAssets([
    {
      id: assetId,
      type: "image",
      typeName: "asset",
      props: {
        name: `${layer.type}-layer.${ext}`,
        src: layer.r2Url,
        w: layerW,
        h: layerH,
        mimeType,
        isAnimated: false,
      },
      meta: {},
    },
  ]);

  const layerShapeId = createShapeId();
  editor.createShape({
    id: layerShapeId,
    type: "image",
    x: layerX,
    y: layerY,
    props: { assetId, w: layerW, h: layerH },
    meta: sanitizeSerializableMeta({
      source: "decomposed-layer",
      layerType: layer.type,
      layerIndex: layer.index,
      decompositionSourceId,
    }),
  });

  return layerShapeId;
}
