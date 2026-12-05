/**
 * Client-side image compression helpers for the canvas.
 *
 * Compression is not an AI operation: the source pixels are re-encoded locally
 * with a canvas, then the compressed blob is uploaded as a new media file.
 * This module stays DOM-safe at import time (everything happens inside
 * functions) because the app is prerendered without a browser.
 */

import { loadCdnImage } from "./cdn-image";
import {
  getImageExportFileName,
  getImageExportMimeType,
  getImageExportSourceFormat,
  type ImageExportFormat,
} from "./download-utils";

export const COMPRESS_FORMATS: readonly ImageExportFormat[] = ["jpg", "webp", "png"];

export const COMPRESS_QUALITY_PRESETS = [
  { id: "high", quality: 0.92 },
  { id: "balanced", quality: 0.82 },
  { id: "small", quality: 0.68 },
] as const;

export type CompressQualityPreset = (typeof COMPRESS_QUALITY_PRESETS)[number]["id"];

export const DEFAULT_COMPRESS_QUALITY_PRESET: CompressQualityPreset = "balanced";

// Browser canvas area limits. Mirrors the guard in canvas-artwork-export.ts so
// oversized sources fail with a clear message instead of a blank encode.
const MAX_COMPRESS_PIXELS = 32_000_000;
const MAX_COMPRESS_DIMENSION = 16_384;

export type ImageCompressErrorCode = "too-large" | "decode-failed" | "encode-failed";

export class ImageCompressError extends Error {
  readonly code: ImageCompressErrorCode;

  constructor(code: ImageCompressErrorCode) {
    super(code);
    this.name = "ImageCompressError";
    this.code = code;
  }
}

export interface CompressedImageResult {
  blob: Blob;
  bytes: number;
  width: number;
  height: number;
}

/**
 * PNG is lossless and barely shrinks in a canvas re-encode, so the default
 * target for a PNG source is WebP. Other sources keep their own format.
 */
export function getDefaultCompressFormat(
  sourceFormat: ImageExportFormat | null,
): ImageExportFormat {
  if (sourceFormat === "jpg" || sourceFormat === "webp") return sourceFormat;
  return "webp";
}

export function getCompressQuality(
  format: ImageExportFormat,
  preset: CompressQualityPreset,
): number | undefined {
  if (format === "png") return undefined;
  return COMPRESS_QUALITY_PRESETS.find((candidate) => candidate.id === preset)?.quality ?? 0.82;
}

export function getCompressedFileName(fileName: string, format: ImageExportFormat): string {
  const exported = getImageExportFileName(fileName, format);
  const match = exported.match(/^(.*)(\.[a-z0-9]+)$/i);
  if (!match) return exported;
  const [, base, extension] = match;
  if (base.endsWith("-compressed")) return exported;
  return `${base}-compressed${extension}`;
}

/** Display name without its file extension, used for "{{name}} (compressed)". */
export function getCompressBaseName(fileName: string): string {
  const trimmed = fileName.trim();
  if (!trimmed) return "image";
  const withoutExtension = trimmed.replace(/\.[^./\\]+$/, "").trim();
  return withoutExtension || "image";
}

export function getCompressFormatLabel(format: ImageExportFormat): string {
  switch (format) {
    case "jpg":
      return "JPG";
    case "webp":
      return "WebP";
    case "png":
      return "PNG";
  }
}

export function formatCompressBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes >= 1024 * 1024) {
    const megabytes = bytes / (1024 * 1024);
    return `${megabytes >= 10 ? Math.round(megabytes) : megabytes.toFixed(1)} MB`;
  }
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${Math.round(bytes)} B`;
}

/** Positive = smaller than the source, negative = larger. */
export function getCompressSavingsPercent(sourceBytes: number, outputBytes: number): number {
  if (!Number.isFinite(sourceBytes) || sourceBytes <= 0) return 0;
  return Math.round((1 - outputBytes / sourceBytes) * 100);
}

export function isCompressOutputLarger(sourceBytes: number, outputBytes: number): boolean {
  return outputBytes >= sourceBytes;
}

export function isWithinCompressLimits(width: number, height: number): boolean {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return false;
  if (width <= 0 || height <= 0) return false;
  if (width > MAX_COMPRESS_DIMENSION || height > MAX_COMPRESS_DIMENSION) return false;
  return width * height <= MAX_COMPRESS_PIXELS;
}

/** Format of an already-uploaded image, inferred from its bytes, name, or URL. */
export function getCompressSourceFormat({
  blob,
  fileName,
  url,
}: {
  blob: Blob;
  fileName?: string;
  url?: string;
}): ImageExportFormat | null {
  return getImageExportSourceFormat({
    mimeType: blob.type || undefined,
    fileName,
    url,
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = loadCdnImage(src);
    image.onload = () => resolve(image);
    image.onerror = () => reject(new ImageCompressError("decode-failed"));
  });
}

/**
 * Re-encode an image blob at its full source resolution. JPG receives a white
 * matte so transparency does not become black; PNG never takes a quality value.
 */
export async function encodeCompressedImage({
  blob,
  format,
  quality,
}: {
  blob: Blob;
  format: ImageExportFormat;
  quality: number | undefined;
}): Promise<CompressedImageResult> {
  const objectUrl = URL.createObjectURL(blob);

  try {
    const image = await loadImageElement(objectUrl);
    const width = image.naturalWidth;
    const height = image.naturalHeight;

    if (!isWithinCompressLimits(width, height)) {
      throw new ImageCompressError("too-large");
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) throw new ImageCompressError("encode-failed");

    if (format === "jpg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
    }

    context.drawImage(image, 0, 0);

    const encodedBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (nextBlob) => {
          if (nextBlob) resolve(nextBlob);
          else reject(new ImageCompressError("encode-failed"));
        },
        getImageExportMimeType(format),
        quality,
      );
    });

    return { blob: encodedBlob, bytes: encodedBlob.size, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
