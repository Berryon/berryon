import {
  Box,
  type Editor,
  type TLImageShape,
  type TLShape,
  type TLShapeId,
  type TLTextShape,
} from "tldraw";
import { i18n } from "@/i18n";
import { loadBrandFont } from "./brand-fonts";
import { selectionRoots } from "./canvas-layer-actions";
import { loadCdnImage } from "./cdn-image";
import {
  downloadBlob,
  encodeImageBlob,
  exportImageAsFormatWithFallback,
  getImageExportFileName,
  type ImageExportFormat,
} from "./download-utils";
import { getTextLayout } from "./shapes/text/text-layout";

const supported = new Set(["group", "image", "text", "vector-box", "geo", "draw", "line", "arrow"]);
export function artworkShapes(editor: Editor, ids: TLShapeId[]) {
  const roots = selectionRoots(editor, ids);
  return editor
    .getCurrentPageShapesSorted()
    .filter((shape) => roots.some((id) => id === shape.id || editor.hasAncestor(shape, id)));
}
export function artworkFingerprint(editor: Editor, ids: TLShapeId[]) {
  const shapes = artworkShapes(editor, ids);
  const ancestors = [
    ...new Set(ids.flatMap((id) => editor.getShapeAncestors(id).map((s) => s.id))),
  ].map((id) => editor.getShape(id));
  const assets = shapes.flatMap((s) =>
    s.type === "image" && (s as TLImageShape).props.assetId
      ? [editor.getAsset((s as TLImageShape).props.assetId!)]
      : [],
  );
  return JSON.stringify([
    editor.getCurrentPageId(),
    ids.map((id) => editor.getShape(id)),
    shapes,
    ancestors,
    assets,
  ]);
}
export function visibleArtworkShapes(editor: Editor, ids: TLShapeId[]) {
  return artworkShapes(editor, ids).filter(
    (shape) => shape.opacity > 0 && !editor.getShapeAncestors(shape).some((s) => s.opacity === 0),
  );
}
export async function renderArtwork(
  editor: Editor,
  ids: TLShapeId[],
  format: "png" | "jpeg" = "png",
  boundsMode: "original" | "content" = "original",
) {
  const fingerprint = artworkFingerprint(editor, ids);
  const shapes = visibleArtworkShapes(editor, ids);
  if (!shapes.length) throw new Error(i18n.t("canvas:layers.exportEmpty"));
  if (shapes.some((s) => !supported.has(s.type)))
    throw new Error(i18n.t("canvas:layers.exportUnsupported"));
  await Promise.all(
    shapes.map(async (s: TLShape) => {
      if (s.type === "text") {
        const l = getTextLayout(s);
        if (l) await Promise.all([loadBrandFont(l.fontId), loadBrandFont("noto-sans-sc")]);
      }
      if (s.type === "image") {
        const asset =
          (s as TLImageShape).props.assetId && editor.getAsset((s as TLImageShape).props.assetId!);
        if (
          !asset?.props.src ||
          ["uploading", "generating", "decomposing", "draft"].includes(String(s.meta.source))
        )
          throw new Error(i18n.t("canvas:layers.exportNotReady"));
        await loadCdnImage(asset.props.src).decode();
      }
    }),
  );
  if (fingerprint !== artworkFingerprint(editor, ids))
    throw new Error(i18n.t("canvas:layers.changedDuringMerge"));
  const boxes = shapes
    .filter((s) => s.type !== "group")
    .map((s) => editor.getShapePageBounds(s)!)
    .filter(Boolean);
  if (!boxes.length) throw new Error(i18n.t("canvas:layers.exportEmpty"));
  const bbox = Box.Common(boxes);
  const padding = Math.max(
    0,
    ...shapes.map((s) => {
      if (s.type !== "text") return 0;
      const l = getTextLayout(s);
      return l ? (l.strokeWidth + l.shadowBlur * 2) * (s as TLTextShape).props.scale : 0;
    }),
  );
  bbox.expandBy(padding);
  const root = ids.length === 1 ? editor.getShape(ids[0]) : undefined;
  const original = root?.meta.exportBounds as
    | { x?: unknown; y?: unknown; w?: unknown; h?: unknown }
    | undefined;
  if (
    boundsMode === "original" &&
    root &&
    original &&
    [original.x, original.y, original.w, original.h].every(
      (n) => typeof n === "number" && Number.isFinite(n),
    ) &&
    Number(original.w) > 0 &&
    Number(original.h) > 0
  ) {
    const box = new Box(
      Number(original.x),
      Number(original.y),
      Number(original.w),
      Number(original.h),
    );
    const transform = editor.getShapePageTransform(root);
    bbox.setTo(Box.FromPoints(box.corners.map((point) => transform.applyToPoint(point))));
  }
  bbox.w = Math.ceil(bbox.w);
  bbox.h = Math.ceil(bbox.h);
  if (bbox.w * bbox.h > 32_000_000 || bbox.w > 16384 || bbox.h > 16384)
    throw new Error(i18n.t("canvas:layers.exportTooLarge"));
  const result = await editor.toImage(
    shapes.filter((s) => s.type !== "group").map((s) => s.id),
    {
      format: "png",
      background: false,
      darkMode: editor.user.getIsDarkMode(),
      padding: 0,
      bounds: bbox,
      pixelRatio: 1,
      scale: 1,
    },
  );
  if (fingerprint !== artworkFingerprint(editor, ids))
    throw new Error(i18n.t("canvas:layers.changedDuringMerge"));
  return {
    ...result,
    blob: format === "jpeg" ? await encodeImageBlob(result.blob, "jpg") : result.blob,
    bbox,
    fingerprint,
  };
}

export async function exportCanvasImage(
  editor: Editor,
  shapeId: TLShapeId,
  url: string,
  fileName: string,
  format: ImageExportFormat,
): Promise<boolean> {
  const shape = editor.getShape(shapeId);
  if (shape?.type !== "image") return false;
  if (!shape.meta.imageStyle && !(shape as TLImageShape).props.crop)
    return (await exportImageAsFormatWithFallback(url, fileName, format)).success;
  try {
    const { blob } = await renderArtwork(editor, [shapeId]);
    const encoded = format === "png" ? blob : await encodeImageBlob(blob, format);
    downloadBlob(encoded, getImageExportFileName(fileName, format));
    return true;
  } catch {
    return false;
  }
}
