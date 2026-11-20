export type PlaceholderMediaType = "image" | "video";

export interface PlaceholderFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation?: number;
}

export interface PlaceholderResizeOptions {
  aspectRatio: string;
  mediaType: PlaceholderMediaType;
  baseSize?: number;
  requestedWidth?: number;
  requestedHeight?: number;
}

export interface PlaceholderDraftMeta {
  aspectRatio?: string;
  mediaType?: PlaceholderMediaType;
  requestedWidth?: number;
  requestedHeight?: number;
  [key: string]: string | number | boolean | undefined;
}

export const LONG_IMAGE_DISPLAY_WIDTH = 420;

export function klingLongImagePlaceholderSize(
  skill: "ecommerce" | "webpage",
  length: "short" | "medium" | "long",
): { width: number; height: number } {
  const sections = skill === "webpage" ? 4 : length === "short" ? 3 : length === "long" ? 10 : 6;
  return { width: LONG_IMAGE_DISPLAY_WIDTH, height: LONG_IMAGE_DISPLAY_WIDTH * sections };
}

/** Readable column for a very tall result. The asset keeps the real pixel size. */
export function getLongImageDisplaySize(
  pixelWidth: number,
  pixelHeight: number,
): { w: number; h: number } {
  const width = LONG_IMAGE_DISPLAY_WIDTH;
  const height = Math.max(1, Math.round((width * pixelHeight) / Math.max(1, pixelWidth)));
  return { w: width, h: height };
}

export function getLongImageResultFrame(
  frame: PlaceholderFrame,
  dimensions: { width: number; height: number },
): PlaceholderFrame {
  const { w, h } = getLongImageDisplaySize(dimensions.width, dimensions.height);
  const dx = (frame.w - w) / 2;
  const dy = (frame.h - h) / 2;
  const rotation = frame.rotation ?? 0;
  return {
    x: frame.x + dx * Math.cos(rotation) - dy * Math.sin(rotation),
    y: frame.y + dx * Math.sin(rotation) + dy * Math.cos(rotation),
    w,
    h,
  };
}

export const DEFAULT_PLACEHOLDER_BASE_SIZE = 640;
export const DEFAULT_VIDEO_PLACEHOLDER_BASE_SIZE = 640;

export function getPlaceholderSize(
  aspectRatio: string,
  mediaType: PlaceholderMediaType,
  baseSize = mediaType === "video"
    ? DEFAULT_VIDEO_PLACEHOLDER_BASE_SIZE
    : DEFAULT_PLACEHOLDER_BASE_SIZE,
): Pick<PlaceholderFrame, "w" | "h"> {
  // Video aspect ratios follow the same long-edge rule as images. "auto" is a
  // provider decision, so the frame stays 16:9 until the real result arrives.
  const normalizedAspectRatio =
    mediaType === "video" && aspectRatio === "auto" ? "16:9" : aspectRatio;
  const [wRatio, hRatio] = normalizedAspectRatio.split(":").map(Number);
  if (!wRatio || !hRatio) {
    if (mediaType === "video") {
      return { w: baseSize, h: Math.max(1, Math.round(baseSize * (9 / 16))) };
    }
    return { w: baseSize, h: baseSize };
  }

  const ratio = wRatio / hRatio;
  if (ratio >= 1) {
    return { w: baseSize, h: Math.max(1, Math.round(baseSize / ratio)) };
  }

  return { w: Math.max(1, Math.round(baseSize * ratio)), h: baseSize };
}

export function getResizedPlaceholderFrame(
  frame: PlaceholderFrame,
  options: PlaceholderResizeOptions,
): PlaceholderFrame {
  const { w, h } = getPlaceholderSize(options.aspectRatio, options.mediaType, options.baseSize);
  const dx = (frame.w - w) / 2;
  const dy = (frame.h - h) / 2;
  const rotation = frame.rotation ?? 0;

  return {
    x: frame.x + dx * Math.cos(rotation) - dy * Math.sin(rotation),
    y: frame.y + dx * Math.sin(rotation) + dy * Math.cos(rotation),
    w,
    h,
  };
}

/**
 * Frame for a finished media result: keep the placeholder's long edge and
 * center, then adopt the real result aspect ratio (preserving rotation).
 */
export function getResizedResultFrame(
  frame: PlaceholderFrame,
  dimensions: { width: number; height: number },
  mediaType: PlaceholderMediaType,
): PlaceholderFrame {
  return getResizedPlaceholderFrame(frame, {
    aspectRatio: `${dimensions.width}:${dimensions.height}`,
    mediaType,
    baseSize: Math.max(frame.w, frame.h),
  });
}

export function getNextPlaceholderDraftState(
  current: {
    frame: PlaceholderFrame;
    meta?: PlaceholderDraftMeta;
  },
  options: PlaceholderResizeOptions,
): {
  frame: PlaceholderFrame;
  meta: PlaceholderDraftMeta;
} {
  // Strip undefined values from meta — tldraw validates that all meta values
  // are JSON-serializable. Spreading shape.meta can include undefined fields.
  const sanitizedMeta: PlaceholderDraftMeta = {};
  const clearRequestedDimensions = options.aspectRatio === "auto";
  const source = current.meta ?? {};
  for (const [key, value] of Object.entries(source)) {
    if (
      value !== undefined &&
      (!clearRequestedDimensions || (key !== "requestedWidth" && key !== "requestedHeight"))
    ) {
      sanitizedMeta[key] = value;
    }
  }

  const requestedDimensions: Pick<PlaceholderDraftMeta, "requestedWidth" | "requestedHeight"> = {};
  if (typeof options.requestedWidth === "number" && Number.isFinite(options.requestedWidth)) {
    requestedDimensions.requestedWidth = options.requestedWidth;
  }
  if (typeof options.requestedHeight === "number" && Number.isFinite(options.requestedHeight)) {
    requestedDimensions.requestedHeight = options.requestedHeight;
  }

  return {
    frame: getResizedPlaceholderFrame(current.frame, options),
    meta: {
      ...sanitizedMeta,
      aspectRatio: options.aspectRatio,
      mediaType: options.mediaType,
      ...requestedDimensions,
    },
  };
}
