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

export function getCropSourceRect(crop: NormalizedCropRect, source: PixelSize): SourceCropRect {
  const normalized = clampCropRect(crop);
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
