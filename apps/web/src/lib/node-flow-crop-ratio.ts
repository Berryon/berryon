import {
  applyCropHandleDrag,
  type CropHandle,
  clampCropRect,
  DEFAULT_CROP_RECT,
  MIN_CROP_SIZE,
  type NormalizedCropRect,
} from "./image-crop-utils";

export const NODE_FLOW_CROP_RATIO_IDS = [
  "free",
  "original",
  "1:1",
  "4:3",
  "3:4",
  "16:9",
  "9:16",
] as const;

export type NodeFlowCropRatioId = (typeof NODE_FLOW_CROP_RATIO_IDS)[number];

export interface NodeFlowCropRatioOption {
  id: NodeFlowCropRatioId;
  labelKey?: "imageTools.ratioFree" | "imageTools.ratioOriginal";
  /** Locale-neutral literal label for numeric ratios. */
  label?: string;
}

export const NODE_FLOW_CROP_RATIOS: readonly NodeFlowCropRatioOption[] = [
  { id: "free", labelKey: "imageTools.ratioFree" },
  { id: "original", labelKey: "imageTools.ratioOriginal" },
  { id: "1:1", label: "1:1" },
  { id: "4:3", label: "4:3" },
  { id: "3:4", label: "3:4" },
  { id: "16:9", label: "16:9" },
  { id: "9:16", label: "9:16" },
];

const NUMERIC_RATIOS: Record<Exclude<NodeFlowCropRatioId, "free" | "original">, number> = {
  "1:1": 1,
  "4:3": 4 / 3,
  "3:4": 3 / 4,
  "16:9": 16 / 9,
  "9:16": 9 / 16,
};

const CROP_RECT_EPSILON = 1e-4;

/** A finite positive width/height ratio; malformed image sizes fall back to a square. */
export function sanitizeImageAspect(width: number, height: number, fallback = 1): number {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return fallback;
  if (width <= 0 || height <= 0) return fallback;
  const aspect = width / height;
  return Number.isFinite(aspect) && aspect > 0 ? aspect : fallback;
}

/**
 * Crop rects are normalized to the preview frame, whose aspect ratio equals the image aspect.
 * A target pixel ratio (e.g. 16:9) therefore maps to `target / imageAspect` in rect space.
 * "original" means the whole image aspect, i.e. a normalized ratio of 1.
 */
export function normalizedRatioForId(id: NodeFlowCropRatioId, imageAspect: number): number | null {
  const aspect = sanitizeImageAspect(imageAspect, 1);
  if (id === "free") return null;
  if (id === "original") return 1;
  return NUMERIC_RATIOS[id] / aspect;
}

function finiteOr(value: number, fallback: number) {
  return Number.isFinite(value) ? value : fallback;
}

/** Repairs NaN/infinite/out-of-bounds crops before they reach geometry helpers or the DOM. */
export function sanitizeCropRect(rect: NormalizedCropRect): NormalizedCropRect {
  return clampCropRect({
    x: finiteOr(rect.x, 0),
    y: finiteOr(rect.y, 0),
    w: finiteOr(rect.w, 1),
    h: finiteOr(rect.h, 1),
  });
}

/** Pixel-space width/height ratio of a normalized crop rect. */
export function cropPixelAspect(rect: NormalizedCropRect, imageAspect: number): number {
  const safe = sanitizeCropRect(rect);
  const aspect = sanitizeImageAspect(imageAspect, 1);
  return (safe.w * aspect) / safe.h;
}

/** Initial crop: the whole image (or a repaired rect), never an invalid out-of-bounds rect. */
export function initialCropRect(rect?: NormalizedCropRect | null): NormalizedCropRect {
  return sanitizeCropRect(rect ?? DEFAULT_CROP_RECT);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** Fit the largest rect that keeps the normalized ratio and stays inside [0,1]. */
function fitRatioSize(
  width: number,
  height: number,
  normalizedRatio: number,
  minSize: number,
): { w: number; h: number } {
  let w = Number.isFinite(width) && width > 0 ? width : minSize;
  let h = Number.isFinite(height) && height > 0 ? height : minSize;
  // First snap the requested size onto the ratio by shrinking the dominant axis.
  if (w / h > normalizedRatio) w = h * normalizedRatio;
  else h = w / normalizedRatio;
  for (let pass = 0; pass < 2; pass += 1) {
    if (w > 1) {
      w = 1;
      h = w / normalizedRatio;
    }
    if (h > 1) {
      h = 1;
      w = h * normalizedRatio;
    }
    if (w < minSize) {
      w = minSize;
      h = w / normalizedRatio;
    }
    if (h < minSize) {
      h = minSize;
      w = h * normalizedRatio;
    }
  }
  return { w: clamp(w, 0, 1), h: clamp(h, 0, 1) };
}

/**
 * Apply a locked ratio to the current crop: keep the center, take the largest rect with the
 * requested ratio that still fits the image and the minimum size.
 */
export function constrainCropToRatio(
  crop: NormalizedCropRect,
  normalizedRatio: number,
  minSize = MIN_CROP_SIZE,
): NormalizedCropRect {
  const safeMin = clamp(minSize, 0.001, 1);
  if (!Number.isFinite(normalizedRatio) || normalizedRatio <= 0)
    return clampCropRect(crop, safeMin);
  const current = clampCropRect(sanitizeCropRect(crop), safeMin);
  const { w, h } = fitRatioSize(current.w, current.h, normalizedRatio, safeMin);
  const centerX = current.x + current.w / 2;
  const centerY = current.y + current.h / 2;
  return clampCropRect(
    {
      x: clamp(centerX - w / 2, 0, 1 - w),
      y: clamp(centerY - h / 2, 0, 1 - h),
      w,
      h,
    },
    safeMin,
  );
}

/**
 * Ratio-locked handle drag. The active edge/corner follows the pointer, the opposite
 * edge/corner stays anchored, and the free axis is derived from the locked ratio.
 */
export function applyCropHandleDragWithRatio(
  crop: NormalizedCropRect,
  handle: CropHandle,
  delta: { dx: number; dy: number },
  normalizedRatio: number,
  minSize = MIN_CROP_SIZE,
): NormalizedCropRect {
  if (!Number.isFinite(normalizedRatio) || normalizedRatio <= 0)
    return applyCropHandleDrag(crop, handle, delta, minSize);
  const safeMin = clamp(minSize, 0.001, 1);
  const current = clampCropRect(sanitizeCropRect(crop), safeMin);
  const raw = applyCropHandleDrag(current, handle, delta, safeMin);
  const hasLeft = handle.includes("left");
  const hasRight = handle.includes("right");
  const hasTop = handle.includes("top");
  const hasBottom = handle.includes("bottom");
  const horizontal = hasLeft || hasRight;
  const vertical = hasTop || hasBottom;

  let width = raw.w;
  let height = raw.h;
  if (horizontal && vertical) {
    // Corner drag: the dominant pointer axis drives the size, the other axis follows the ratio.
    if (Math.abs(delta.dx) >= Math.abs(delta.dy) * normalizedRatio)
      height = width / normalizedRatio;
    else width = height * normalizedRatio;
  } else if (horizontal) {
    height = width / normalizedRatio;
  } else {
    width = height * normalizedRatio;
  }
  const fitted = fitRatioSize(width, height, normalizedRatio, safeMin);

  const right = current.x + current.w;
  const bottom = current.y + current.h;
  let x: number;
  if (hasLeft) x = right - fitted.w;
  else if (hasRight) x = current.x;
  else x = current.x + current.w / 2 - fitted.w / 2;
  let y: number;
  if (hasTop) y = bottom - fitted.h;
  else if (hasBottom) y = current.y;
  else y = current.y + current.h / 2 - fitted.h / 2;

  return clampCropRect(
    {
      x: clamp(x, 0, 1 - fitted.w),
      y: clamp(y, 0, 1 - fitted.h),
      w: fitted.w,
      h: fitted.h,
    },
    safeMin,
  );
}

export function sameCropRect(a: NormalizedCropRect, b: NormalizedCropRect): boolean {
  return (
    Math.abs(a.x - b.x) <= CROP_RECT_EPSILON &&
    Math.abs(a.y - b.y) <= CROP_RECT_EPSILON &&
    Math.abs(a.w - b.w) <= CROP_RECT_EPSILON &&
    Math.abs(a.h - b.h) <= CROP_RECT_EPSILON
  );
}

export function cropRatioLabel(option: NodeFlowCropRatioOption): string {
  return option.label ?? option.id;
}
