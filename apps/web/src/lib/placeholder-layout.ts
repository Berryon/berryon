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

export const DEFAULT_PLACEHOLDER_BASE_SIZE = 640;
export const DEFAULT_VIDEO_PLACEHOLDER_BASE_SIZE = 320;

export function getPlaceholderSize(
  aspectRatio: string,
  mediaType: PlaceholderMediaType,
  baseSize = mediaType === "video"
    ? DEFAULT_VIDEO_PLACEHOLDER_BASE_SIZE
    : DEFAULT_PLACEHOLDER_BASE_SIZE,
): Pick<PlaceholderFrame, "w" | "h"> {
  if (mediaType === "video") {
    if (aspectRatio === "9:16") {
      return { w: Math.round(baseSize * (9 / 16)), h: baseSize };
    }

    return { w: baseSize, h: Math.round(baseSize * (9 / 16)) };
  }

  const [wRatio, hRatio] = aspectRatio.split(":").map(Number);
  if (!wRatio || !hRatio) return { w: baseSize, h: baseSize };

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
