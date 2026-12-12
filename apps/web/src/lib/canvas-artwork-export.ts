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
import {
  buildImageAdjustmentFilterCss,
  type ImageAdjustments,
  isDefaultImageAdjustments,
  parseImageAdjustments,
  readImageFlipState,
} from "./image-adjustments";
import { getTextLayout } from "./shapes/text/text-layout";

const supported = new Set([
  "group",
  "image",
  "text",
  "vector-box",
  "svg",
  "geo",
  "draw",
  "line",
  "arrow",
]);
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

export function normalizeExportRotation(rotation: number | undefined): number {
  if (typeof rotation !== "number" || !Number.isFinite(rotation)) return 0;
  const normalized = ((rotation % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return Math.min(normalized, Math.PI * 2 - normalized) > 1e-4 ? normalized : 0;
}

export function getRotatedExportDimensions(
  width: number,
  height: number,
  rotation: number,
): { width: number; height: number } {
  const cos = Math.abs(Math.cos(rotation));
  const sin = Math.abs(Math.sin(rotation));
  return {
    width: Math.max(1, Math.round(width * cos + height * sin)),
    height: Math.max(1, Math.round(width * sin + height * cos)),
  };
}

/**
 * Draws `src` onto an offscreen canvas with the non-destructive Adjust filter,
 * Flip transform, and shape rotation applied, so exported files match what the canvas shows.
 */
async function bakeImageEffects(
  src: string,
  adjustments: ImageAdjustments,
  flipX: boolean,
  flipY: boolean,
  displayWidth: number,
  rotation = 0,
): Promise<Blob> {
  const image = loadCdnImage(src);
  await image.decode();
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (!width || !height) throw new Error("image-decode-failed");
  const { width: outWidth, height: outHeight } = getRotatedExportDimensions(
    width,
    height,
    rotation,
  );
  const canvas = document.createElement("canvas");
  canvas.width = outWidth;
  canvas.height = outHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas-context-failed");
  // CSS blur is measured in on-canvas pixels; scale it up to the exported resolution.
  const resolutionScale = displayWidth > 0 ? width / displayWidth : 1;
  context.filter = buildImageAdjustmentFilterCss({
    ...adjustments,
    blur: adjustments.blur * resolutionScale,
  });
  context.translate(outWidth / 2, outHeight / 2);
  if (rotation) context.rotate(rotation);
  if (flipX || flipY) context.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  context.drawImage(image, -width / 2, -height / 2, width, height);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("canvas-encode-failed"))),
      "image/png",
    ),
  );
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
  const imageShape = shape as TLImageShape;
  const styled = Boolean(imageShape.meta.imageStyle) || Boolean(imageShape.props.crop);
  const adjustments = parseImageAdjustments(imageShape.meta.adjustments);
  const { flipX, flipY } = readImageFlipState(imageShape.meta);
  const rotationToBake = styled ? 0 : normalizeExportRotation(imageShape.rotation);
  const hasEffects =
    !isDefaultImageAdjustments(adjustments) || flipX || flipY || rotationToBake !== 0;
  if (!styled && !hasEffects)
    return (await exportImageAsFormatWithFallback(url, fileName, format)).success;
  let objectUrl: string | null = null;
  try {
    let blob: Blob | null = null;
    if (styled) blob = (await renderArtwork(editor, [shapeId])).blob;
    if (hasEffects) {
      let source = url;
      if (blob) {
        objectUrl = URL.createObjectURL(blob);
        source = objectUrl;
      }
      blob = await bakeImageEffects(
        source,
        adjustments,
        flipX,
        flipY,
        imageShape.props.w,
        rotationToBake,
      );
    }
    if (!blob) return false;
    const encoded = format === "png" ? blob : await encodeImageBlob(blob, format);
    downloadBlob(encoded, getImageExportFileName(fileName, format));
    return true;
  } catch {
    return false;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}
