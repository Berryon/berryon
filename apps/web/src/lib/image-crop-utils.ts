import type { TLImageShape } from "tldraw";
import { usesNativeImageEditing } from "@/components/canvas/media-interaction-policy";
import { readGenerationBinding } from "./generation-binding";
import { readImageFlipState } from "./image-adjustments";
import type { ImageMeta } from "./image-assets";
import { usesNativeImageRenderer } from "./image-display-state";

export type ImageEditRegion = NonNullable<TLImageShape["props"]["crop"]> & {
  flipX?: boolean;
  flipY?: boolean;
};

/** tldraw flips the source inside its crop. Berryon's menu flips the visible frame. */
export function getImageEditRegion(shape: TLImageShape): ImageEditRegion {
  const meta = shape.meta as ImageMeta;
  // CanvasImageBytes renders only the outer menu flips, even after a negative resize.
  const native =
    usesNativeImageEditing(shape.meta) ||
    usesNativeImageRenderer(meta.name || "", meta.source, readGenerationBinding(meta)?.status);
  const { crop } = shape.props;
  const flipX = native && shape.props.flipX;
  const flipY = native && shape.props.flipY;
  const { topLeft, bottomRight } = crop ?? {
    topLeft: { x: 0, y: 0 },
    bottomRight: { x: 1, y: 1 },
  };
  const frame = readImageFlipState(shape.meta);
  return {
    topLeft: {
      x: flipX ? 1 - bottomRight.x : topLeft.x,
      y: flipY ? 1 - bottomRight.y : topLeft.y,
    },
    bottomRight: {
      x: flipX ? 1 - topLeft.x : bottomRight.x,
      y: flipY ? 1 - topLeft.y : bottomRight.y,
    },
    flipX: frame.flipX !== Boolean(flipX),
    flipY: frame.flipY !== Boolean(flipY),
  };
}

export function mapDisplayPointToAsset(
  point: { x: number; y: number },
  region?: ImageEditRegion | null,
) {
  const x = clamp(Number.isFinite(point.x) ? point.x : 0, 0, 1);
  const y = clamp(Number.isFinite(point.y) ? point.y : 0, 0, 1);
  if (!region) return { x, y };
  const { topLeft, bottomRight, flipX, flipY } = region;
  return {
    x: clamp(topLeft.x + (flipX ? 1 - x : x) * (bottomRight.x - topLeft.x), 0, 1),
    y: clamp(topLeft.y + (flipY ? 1 - y : y) * (bottomRight.y - topLeft.y), 0, 1),
  };
}

export function mapDisplayRectToAsset(rect: NormalizedCropRect, region?: ImageEditRegion | null) {
  const a = mapDisplayPointToAsset(rect, region);
  const b = mapDisplayPointToAsset({ x: rect.x + rect.w, y: rect.y + rect.h }, region);
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(b.x - a.x),
    h: Math.abs(b.y - a.y),
  };
}

export interface NormalizedCropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type CropHandle =
  | "top-left"
  | "top"
  | "top-right"
  | "right"
  | "bottom-right"
  | "bottom"
  | "bottom-left"
  | "left";

export interface PixelSize {
  width: number;
  height: number;
}

export interface SourceCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export const DEFAULT_CROP_RECT: NormalizedCropRect = { x: 0, y: 0, w: 1, h: 1 };
export const MIN_CROP_SIZE = 0.05;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function roundCrop(rect: NormalizedCropRect): NormalizedCropRect {
  return {
    x: Number(rect.x.toFixed(6)),
    y: Number(rect.y.toFixed(6)),
    w: Number(rect.w.toFixed(6)),
    h: Number(rect.h.toFixed(6)),
  };
}

export function clampCropRect(
  rect: NormalizedCropRect,
  minSize = MIN_CROP_SIZE,
): NormalizedCropRect {
  const safeMin = clamp(minSize, 0.001, 1);
  const w = clamp(rect.w, safeMin, 1);
  const h = clamp(rect.h, safeMin, 1);
  const x = clamp(rect.x, 0, 1 - w);
  const y = clamp(rect.y, 0, 1 - h);
  return roundCrop({ x, y, w, h });
}

export function applyCropHandleDrag(
  crop: NormalizedCropRect,
  handle: CropHandle,
  delta: { dx: number; dy: number },
  minSize = MIN_CROP_SIZE,
): NormalizedCropRect {
  const right = crop.x + crop.w;
  const bottom = crop.y + crop.h;

  let x = crop.x;
  let y = crop.y;
  let w = crop.w;
  let h = crop.h;

  if (handle.includes("left")) {
    x = clamp(crop.x + delta.dx, 0, right - minSize);
    w = right - x;
  }
  if (handle.includes("right")) {
    w = clamp(crop.w + delta.dx, minSize, 1 - crop.x);
  }
  if (handle.includes("top")) {
    y = clamp(crop.y + delta.dy, 0, bottom - minSize);
    h = bottom - y;
  }
  if (handle.includes("bottom")) {
    h = clamp(crop.h + delta.dy, minSize, 1 - crop.y);
  }

  return clampCropRect({ x, y, w, h }, minSize);
}

export function getCropSourceRect(
  crop: NormalizedCropRect,
  source: PixelSize,
  region?: ImageEditRegion,
): SourceCropRect {
  // Apply the minimum size in the visible frame, before composing an existing crop.
  const frame = clampCropRect(crop);
  const normalized = region ? mapDisplayRectToAsset(frame, region) : frame;
  const sx = Math.round(normalized.x * source.width);
  const sy = Math.round(normalized.y * source.height);
  const sw = Math.max(1, Math.round(normalized.w * source.width));
  const sh = Math.max(1, Math.round(normalized.h * source.height));
  return { sx, sy, sw, sh };
}

export function getCropOutputSize(options: {
  crop: NormalizedCropRect;
  source: PixelSize;
  shape: PixelSize;
}): PixelSize {
  const normalized = clampCropRect(options.crop);
  const scaleX = options.source.width / options.shape.width;
  const scaleY = options.source.height / options.shape.height;
  return {
    width: Math.max(1, Math.round(options.shape.width * normalized.w * scaleX)),
    height: Math.max(1, Math.round(options.shape.height * normalized.h * scaleY)),
  };
}

export function getCroppedShapeBounds(options: {
  crop: NormalizedCropRect;
  shape: { x: number; y: number; width: number; height: number };
}) {
  const normalized = clampCropRect(options.crop);
  return {
    x: options.shape.x + options.shape.width * normalized.x,
    y: options.shape.y + options.shape.height * normalized.y,
    width: Math.max(1, options.shape.width * normalized.w),
    height: Math.max(1, options.shape.height * normalized.h),
  };
}
