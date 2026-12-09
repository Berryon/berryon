import { MAX_UPLOAD_SIZE } from "../schemas/ai-image";

/**
 * Shared upstream-safe limits and on-demand preprocessing rules for reference
 * images submitted to image generation, video generation, and video edit tasks.
 *
 * Grounded in APIMart's upstream behavior:
 * - Upstream rejects ~40MP+ inputs with `invalid_media` / `invalid_image_file`.
 * - Recommended safe inputs: <= 4096 px long edge (<= 2048 px for video),
 *   <= 10 MiB, standard 8-bit sRGB JPEG or PNG (EXIF stripped).
 *
 * Compliant JPEG/PNG/WebP references within limits pass through untouched with
 * zero preprocessing latency; oversized or non-standard references are scaled
 * and normalized into `generation-prepared/` without mutating the user's canvas
 * original.
 */

export const REFERENCE_IMAGE_MAX_INPUT_BYTES = MAX_UPLOAD_SIZE; // 20 MiB hard upload ceiling
export const REFERENCE_IMAGE_MAX_INPUT_PIXELS = 100_000_000; // 100 MP decompression guard
export const REFERENCE_IMAGE_TARGET_MAX_BYTES = 10 * 1024 * 1024; // 10 MiB upstream-safe ceiling

export const IMAGE_REFERENCE_MAX_DIMENSION = 4096;
export const IMAGE_REFERENCE_MAX_PIXELS = 16_777_216; // 4096 x 4096 (~16.8 MP)

export const VIDEO_REFERENCE_MAX_DIMENSION = 2048;
export const VIDEO_REFERENCE_MAX_PIXELS = 4_194_304; // 2048 x 2048 (~4.2 MP)

export const REFERENCE_IMAGE_DIRECT_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export const REFERENCE_IMAGE_PREPARABLE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

export type ReferenceImageKind = "image" | "video";

export interface ReferenceImageFacts {
  width?: number | null;
  height?: number | null;
  fileSize?: number | null;
  mimeType?: string | null;
}

export interface ReferenceImageIssue {
  code: "INVALID_REFERENCE_IMAGE" | "REFERENCE_IMAGE_TOO_LARGE";
  message: string;
}

export interface ReferenceImagePreparationSpec {
  resizeMaxDimension: number;
  maxPixels: number;
  maxBytes: number;
  imageFormat: "jpeg-or-png";
}

function normalizeMimeType(mimeType: string | null | undefined): string | undefined {
  const normalized = mimeType?.split(";", 1)[0]?.trim().toLowerCase();
  if (!normalized) return undefined;
  return normalized === "image/jpg" ? "image/jpeg" : normalized;
}

export function getReferenceImagePreparationSpec(
  kind: ReferenceImageKind,
): ReferenceImagePreparationSpec {
  if (kind === "video") {
    return {
      resizeMaxDimension: VIDEO_REFERENCE_MAX_DIMENSION,
      maxPixels: VIDEO_REFERENCE_MAX_PIXELS,
      maxBytes: REFERENCE_IMAGE_TARGET_MAX_BYTES,
      imageFormat: "jpeg-or-png",
    };
  }
  return {
    resizeMaxDimension: IMAGE_REFERENCE_MAX_DIMENSION,
    maxPixels: IMAGE_REFERENCE_MAX_PIXELS,
    maxBytes: REFERENCE_IMAGE_TARGET_MAX_BYTES,
    imageFormat: "jpeg-or-png",
  };
}

/**
 * Hard-rejection check run at submission time before reserving credits.
 * Only rejects inputs that cannot or should not be normalized (unsupported
 * formats like GIF, files above the upload byte cap, or >100 MP decode bombs).
 */
export function getReferenceImageIssue(
  facts: ReferenceImageFacts,
  options?: { maxInputBytes?: number },
): ReferenceImageIssue | null {
  const mimeType = normalizeMimeType(facts.mimeType);
  if (mimeType && !REFERENCE_IMAGE_PREPARABLE_MIME_TYPES.has(mimeType)) {
    return {
      code: "INVALID_REFERENCE_IMAGE",
      message: `Unsupported reference image format (${mimeType}). Use JPEG, PNG, or WebP.`,
    };
  }

  const maxBytes = options?.maxInputBytes ?? REFERENCE_IMAGE_MAX_INPUT_BYTES;
  if (typeof facts.fileSize === "number" && facts.fileSize > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      code: "REFERENCE_IMAGE_TOO_LARGE",
      message: `Reference image exceeds the ${maxMb} MB file size limit.`,
    };
  }

  if (
    typeof facts.width === "number" &&
    typeof facts.height === "number" &&
    facts.width > 0 &&
    facts.height > 0 &&
    facts.width * facts.height > REFERENCE_IMAGE_MAX_INPUT_PIXELS
  ) {
    return {
      code: "REFERENCE_IMAGE_TOO_LARGE",
      message: "Reference image exceeds the 100 MP maximum resolution limit.",
    };
  }

  return null;
}

/**
 * Returns true when a valid reference image should be resized / re-encoded into
 * `generation-prepared/` before sending to upstream providers.
 *
 * Normal JPEG/PNG/WebP images within the kind's dimension, pixel, and 10 MiB
 * bounds return false so they pass through with zero extra latency.
 */
export function needsReferenceImagePreparation(
  facts: ReferenceImageFacts,
  kind: ReferenceImageKind,
): boolean {
  const spec = getReferenceImagePreparationSpec(kind);
  const mimeType = normalizeMimeType(facts.mimeType);

  // Unknown metadata: inspect and normalize safely rather than risking an upstream rejection.
  if (
    !mimeType ||
    typeof facts.width !== "number" ||
    typeof facts.height !== "number" ||
    facts.width <= 0 ||
    facts.height <= 0 ||
    typeof facts.fileSize !== "number" ||
    facts.fileSize <= 0
  ) {
    return true;
  }

  if (!REFERENCE_IMAGE_DIRECT_MIME_TYPES.has(mimeType)) {
    return true;
  }

  if (
    Math.max(facts.width, facts.height) > spec.resizeMaxDimension ||
    facts.width * facts.height > spec.maxPixels ||
    facts.fileSize > spec.maxBytes
  ) {
    return true;
  }

  return false;
}
