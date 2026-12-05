import {
  NODE_FLOW_IMAGE_EDIT_MAX_SIZE,
  NODE_FLOW_IMAGE_EDIT_MIN_SIZE,
  type NodeFlowImageEditSize,
} from "./node-flow-image-edit-types";

export type ImageSizeField = "width" | "height";

export type ImageSizeIssue = "missing" | "not-integer" | "below-min" | "above-max";

export type ImageSizeIssues = Partial<Record<ImageSizeField, ImageSizeIssue>>;

export type ImageSizeValidation =
  | { ok: true; size: NodeFlowImageEditSize }
  | { ok: false; issues: ImageSizeIssues };

function safeSourceSize(source: NodeFlowImageEditSize): NodeFlowImageEditSize {
  const width = Number.isFinite(source.width) && source.width > 0 ? Math.round(source.width) : 1;
  const height =
    Number.isFinite(source.height) && source.height > 0 ? Math.round(source.height) : 1;
  return { width: Math.max(1, width), height: Math.max(1, height) };
}

/** Accepts only non-negative whole-number text; callers keep the raw text for validation. */
export function parseImageSizeField(value: string): number | null {
  const trimmed = value.trim();
  if (!/^[0-9]+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function getImageSizeIssue(value: string): ImageSizeIssue | null {
  const trimmed = value.trim();
  if (!trimmed) return "missing";
  if (!/^[0-9]+$/.test(trimmed)) return "not-integer";
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) return "above-max";
  if (parsed < NODE_FLOW_IMAGE_EDIT_MIN_SIZE) return "below-min";
  if (parsed > NODE_FLOW_IMAGE_EDIT_MAX_SIZE) return "above-max";
  return null;
}

export function validateImageSize(widthInput: string, heightInput: string): ImageSizeValidation {
  const widthIssue = getImageSizeIssue(widthInput);
  const heightIssue = getImageSizeIssue(heightInput);
  if (widthIssue || heightIssue)
    return {
      ok: false,
      issues: {
        ...(widthIssue ? { width: widthIssue } : {}),
        ...(heightIssue ? { height: heightIssue } : {}),
      },
    };
  return {
    ok: true,
    size: {
      width: Number(widthInput.trim()),
      height: Number(heightInput.trim()),
    },
  };
}

/** Rounds to a whole pixel and clamps into the contract's inclusive range. */
export function clampImageSize(value: number): number {
  if (!Number.isFinite(value)) return NODE_FLOW_IMAGE_EDIT_MIN_SIZE;
  return Math.min(
    NODE_FLOW_IMAGE_EDIT_MAX_SIZE,
    Math.max(NODE_FLOW_IMAGE_EDIT_MIN_SIZE, Math.round(value)),
  );
}

/**
 * Derives the other dimension from the source aspect ratio. Whole pixels only and never
 * zero, so a tiny typed value cannot collapse the derivative.
 */
export function applyAspectRatio(
  source: NodeFlowImageEditSize,
  changed: ImageSizeField,
  value: number,
): NodeFlowImageEditSize {
  const sourceSize = safeSourceSize(source);
  if (!Number.isFinite(value)) return sourceSize;
  const rounded = Math.max(1, Math.round(value));
  if (changed === "width")
    return {
      width: rounded,
      height: Math.max(1, Math.round((rounded * sourceSize.height) / sourceSize.width)),
    };
  return {
    width: Math.max(1, Math.round((rounded * sourceSize.width) / sourceSize.height)),
    height: rounded,
  };
}

/** Used when the user re-enables the aspect lock: keep the last usable anchor. */
export function getAspectLockedSize(
  source: NodeFlowImageEditSize,
  size: { width: number | null; height: number | null },
): NodeFlowImageEditSize {
  if (size.width !== null) return applyAspectRatio(source, "width", size.width);
  if (size.height !== null) return applyAspectRatio(source, "height", size.height);
  return safeSourceSize(source);
}

export function formatImageSize(size: NodeFlowImageEditSize): string {
  return `${Math.round(size.width)} × ${Math.round(size.height)}`;
}
