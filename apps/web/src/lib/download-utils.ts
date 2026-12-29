/**
 * Utility functions for downloading files from the canvas.
 */

import { loadCdnImage } from "./cdn-image";

export const IMAGE_EXPORT_FORMATS = ["jpg", "webp", "png"] as const;

export type ImageExportFormat = (typeof IMAGE_EXPORT_FORMATS)[number];

type ImageExportMimeType = "image/jpeg" | "image/png" | "image/webp";

const IMAGE_EXPORT_MIME_TYPES: Record<ImageExportFormat, ImageExportMimeType> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

const IMAGE_EXPORT_EXTENSIONS: Record<ImageExportFormat, string> = {
  jpg: "jpg",
  png: "png",
  webp: "webp",
};

const IMAGE_EXTENSION_FORMATS: Record<string, ImageExportFormat> = {
  jpeg: "jpg",
  jpg: "jpg",
  png: "png",
  webp: "webp",
};

const SAFE_BLANK_OPEN_FEATURES = "noopener,noreferrer";

/**
 * Fetch a file as blob. Works with data URLs and remote URLs.
 */
export async function fetchAsBlob(url: string, signal?: AbortSignal): Promise<Blob> {
  if (url.startsWith("data:")) {
    const response = await fetch(url, { signal });
    return response.blob();
  }
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Failed to fetch: ${response.status}`);
  }
  return response.blob();
}

/**
 * Trigger browser download for a blob.
 */
export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}

/** Trigger a browser download for an in-memory blob (e.g. a compressed copy). */
export function downloadBlob(blob: Blob, fileName: string): void {
  triggerBlobDownload(blob, fileName);
}

export function getImageExportMimeType(format: ImageExportFormat): ImageExportMimeType {
  return IMAGE_EXPORT_MIME_TYPES[format];
}

export function getImageExportFileName(fileName: string, format: ImageExportFormat): string {
  const extension = IMAGE_EXPORT_EXTENSIONS[format];
  const trimmedName = fileName.trim();
  const baseName = trimmedName.replace(/\.[^./\\]+$/, "") || "image";
  return `${baseName}.${extension}`;
}

export function getImageExportFormatFromMimeType(
  mimeType: string | undefined,
): ImageExportFormat | null {
  if (!mimeType) return null;
  if (mimeType === "image/jpeg" || mimeType === "image/pjpeg") return "jpg";
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return null;
}

export function getImageExportFormatFromFileName(
  fileName: string | undefined,
): ImageExportFormat | null {
  if (!fileName) return null;
  const extension = fileName
    .split(/[?#]/, 1)[0]
    ?.match(/\.([a-z0-9]+)$/i)?.[1]
    ?.toLowerCase();
  if (!extension) return null;
  return IMAGE_EXTENSION_FORMATS[extension] ?? null;
}

function getImageExportFormatFromUrl(url: string | undefined): ImageExportFormat | null {
  if (!url) return null;
  const dataMimeType = url.match(/^data:([^;,]+)/)?.[1];
  const dataFormat = getImageExportFormatFromMimeType(dataMimeType);
  if (dataFormat) return dataFormat;

  try {
    return getImageExportFormatFromFileName(new URL(url, "https://berryon.local").pathname);
  } catch {
    return getImageExportFormatFromFileName(url);
  }
}

export function getImageExportSourceFormat({
  mimeType,
  fileName,
  url,
}: {
  mimeType?: string;
  fileName?: string;
  url?: string;
}): ImageExportFormat | null {
  return (
    getImageExportFormatFromMimeType(mimeType) ??
    getImageExportFormatFromFileName(fileName) ??
    getImageExportFormatFromUrl(url)
  );
}

export function shouldTranscodeImageForExport(
  source: { mimeType?: string; fileName?: string; url?: string },
  targetFormat: ImageExportFormat,
): boolean {
  return getImageExportSourceFormat(source) !== targetFormat;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = loadCdnImage(src);
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image-load-failed"));
  });
}

export async function encodeImageBlob(blob: Blob, format: ImageExportFormat): Promise<Blob> {
  const objectUrl = URL.createObjectURL(blob);

  try {
    const image = await loadImageElement(objectUrl);
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;

    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas-context-failed");

    if (format === "jpg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }

    context.drawImage(image, 0, 0);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (exportedBlob) => {
          if (!exportedBlob) {
            reject(new Error("canvas-export-failed"));
            return;
          }
          resolve(exportedBlob);
        },
        getImageExportMimeType(format),
        format === "png" ? undefined : 0.92,
      );
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Download a single file using fetch + blob approach.
 * Returns { success: true } on success, { success: false } on failure.
 */
export async function downloadFile(url: string, fileName: string): Promise<{ success: boolean }> {
  try {
    const blob = await fetchAsBlob(url);
    triggerBlobDownload(blob, fileName);
    return { success: true };
  } catch (error) {
    console.error("Download failed for:", fileName, error);
    return { success: false };
  }
}

/**
 * Download a remote URL with fallback to opening in new tab if fetch fails.
 */
export async function downloadFileWithFallback(url: string, fileName: string): Promise<void> {
  const result = await downloadFile(url, fileName);
  if (!result.success) {
    // Fallback: open in new tab if fetch fails (e.g., CORS issues)
    window.open(url, "_blank", SAFE_BLANK_OPEN_FEATURES);
  }
}

export interface ImageExportResult {
  success: boolean;
  converted: boolean;
  fallbackOpened?: boolean;
}

export async function exportImageAsFormat(
  url: string,
  fileName: string,
  format: ImageExportFormat,
): Promise<ImageExportResult> {
  try {
    const blob = await fetchAsBlob(url);
    const exportFileName = getImageExportFileName(fileName, format);
    const shouldTranscode = shouldTranscodeImageForExport(
      { mimeType: blob.type, fileName, url },
      format,
    );

    if (!shouldTranscode) {
      triggerBlobDownload(blob, exportFileName);
      return { success: true, converted: false };
    }

    const exportedBlob = await encodeImageBlob(blob, format);
    triggerBlobDownload(exportedBlob, exportFileName);
    return { success: true, converted: true };
  } catch (error) {
    console.error("Image export failed for:", fileName, error);
    return { success: false, converted: false };
  }
}

export async function exportImageAsFormatWithFallback(
  url: string,
  fileName: string,
  format: ImageExportFormat,
): Promise<ImageExportResult> {
  const result = await exportImageAsFormat(url, fileName, format);
  if (result.success) return result;

  const sourceFormat = getImageExportSourceFormat({ fileName, url });
  if (sourceFormat === format) {
    window.open(url, "_blank", SAFE_BLANK_OPEN_FEATURES);
    return { success: true, converted: false, fallbackOpened: true };
  }

  return result;
}

export interface FileToDownload {
  url: string;
  fileName: string;
}

/**
 * Download multiple files as a zip archive.
 */
export async function downloadFilesAsZip(
  files: FileToDownload[],
  zipFileName: string,
): Promise<{ success: boolean; failedCount: number }> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  let failedCount = 0;

  // Fetch all files and add to zip
  await Promise.all(
    files.map(async ({ url, fileName }) => {
      try {
        const blob = await fetchAsBlob(url);
        zip.file(fileName, blob);
      } catch (error) {
        console.error("Failed to fetch file for zip:", fileName, error);
        failedCount++;
      }
    }),
  );

  // Generate and download zip
  if (Object.keys(zip.files).length === 0) {
    return { success: false, failedCount };
  }

  try {
    const zipBlob = await zip.generateAsync({ type: "blob" });
    triggerBlobDownload(zipBlob, zipFileName);
    return { success: true, failedCount };
  } catch (error) {
    console.error("Failed to generate zip:", error);
    return { success: false, failedCount: files.length };
  }
}
