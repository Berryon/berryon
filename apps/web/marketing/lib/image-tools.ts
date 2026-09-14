export const IMAGE_FORMAT_OPTIONS = [
  { mimeType: "image/png", label: "PNG" },
  { mimeType: "image/jpeg", label: "JPG" },
  { mimeType: "image/webp", label: "WebP" },
] as const;

export type ImageFormatMime = (typeof IMAGE_FORMAT_OPTIONS)[number]["mimeType"];

export interface LoadedImageFile {
  image: HTMLImageElement;
  objectUrl: string;
  width: number;
  height: number;
}

export interface ImageToolOutput {
  id: string;
  fileName: string;
  blob: Blob;
  url: string;
  width: number;
  height: number;
}

interface SliceInput {
  sourceWidth: number;
  sourceHeight: number;
  cutYs: number[];
}

interface RenderImageBlobOptions {
  background?: string;
  destination?: { x: number; y: number; width: number; height: number };
  image: CanvasImageSource;
  sourceX?: number;
  sourceY?: number;
  sourceWidth: number;
  sourceHeight: number;
  outputWidth: number;
  outputHeight: number;
  mimeType: ImageFormatMime;
  quality?: number;
}

export function getImageFormatExtension(mimeType: ImageFormatMime | string): string {
  switch (mimeType) {
    case "image/png":
      return "png";
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
    default:
      return "png";
  }
}

export function getImageBaseName(fileName: string): string {
  return fileName.trim().replace(/\.[^.]+$/, "") || "image";
}

export function buildImageToolFileName(
  baseName: string,
  suffix: string,
  mimeType: ImageFormatMime,
): string {
  return `${getImageBaseName(baseName)}-${suffix}.${getImageFormatExtension(mimeType)}`;
}

export function formatImageToolBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) {
    return `${kilobytes.toFixed(1)} KB`;
  }

  return `${(kilobytes / 1024).toFixed(1)} MB`;
}

export function getHeightPresets(sourceWidth: number) {
  const width = normalizePositiveNumber(sourceWidth);

  return [
    { id: "square", label: "Square", ratio: "1:1", height: width },
    { id: "portrait", label: "Portrait", ratio: "4:5", height: Math.round(width * (5 / 4)) },
    { id: "post", label: "Tall post", ratio: "3:4", height: Math.round(width * (4 / 3)) },
    { id: "story", label: "Story", ratio: "9:16", height: Math.round(width * (16 / 9)) },
  ] as const;
}

export function calculateEqualCutYs({
  sourceHeight,
  targetHeight,
}: {
  sourceHeight: number;
  targetHeight: number;
}) {
  const height = normalizePositiveNumber(sourceHeight);
  const sliceHeight = normalizePositiveNumber(targetHeight);
  const cuts: number[] = [];
  let y = sliceHeight;

  while (y < height) {
    cuts.push(Math.round(y));
    y += sliceHeight;
  }

  return cuts;
}

export function calculateSlices(input: SliceInput) {
  const sourceWidth = normalizePositiveNumber(input.sourceWidth);
  const sourceHeight = normalizePositiveNumber(input.sourceHeight);
  const boundaries = [0, ...normalizeCutYs(input.cutYs, sourceHeight), sourceHeight];

  return boundaries.slice(0, -1).map((sourceY, index) => {
    const nextY = boundaries[index + 1];
    const sourceSliceHeight = nextY - sourceY;

    return {
      index: index + 1,
      sourceX: 0,
      sourceY,
      sourceWidth,
      sourceHeight: sourceSliceHeight,
      outputWidth: sourceWidth,
      outputHeight: sourceSliceHeight,
    };
  });
}

export async function loadImageFile(file: File): Promise<LoadedImageFile> {
  const objectUrl = URL.createObjectURL(file);
  const image = new Image(); // local blob URL from user upload

  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("IMAGE_LOAD_FAILED"));
      image.src = objectUrl;
    });
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }

  return {
    image,
    objectUrl,
    width: image.naturalWidth,
    height: image.naturalHeight,
  };
}

export async function renderImageBlob(options: RenderImageBlobOptions): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = options.outputWidth;
  canvas.height = options.outputHeight;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("CANVAS_CONTEXT_UNAVAILABLE");
  }

  if (options.background) {
    context.fillStyle = options.background;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }

  context.drawImage(
    options.image,
    options.sourceX ?? 0,
    options.sourceY ?? 0,
    options.sourceWidth,
    options.sourceHeight,
    options.destination?.x ?? 0,
    options.destination?.y ?? 0,
    options.destination?.width ?? options.outputWidth,
    options.destination?.height ?? options.outputHeight,
  );

  return canvasToBlob(canvas, options.mimeType, options.quality);
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: ImageFormatMime,
  quality = 0.92,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("IMAGE_EXPORT_FAILED"));
          return;
        }

        resolve(blob);
      },
      mimeType,
      quality,
    );
  });
}

function normalizePositiveNumber(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 1;
  }

  return Math.max(1, Math.round(value));
}

function normalizeCutYs(cutYs: number[], sourceHeight: number): number[] {
  const roundedCutYs = cutYs
    .filter((cutY) => Number.isFinite(cutY) && cutY > 0 && cutY < sourceHeight)
    .map((cutY) => Math.round(cutY));

  return Array.from(new Set(roundedCutYs)).sort((a, b) => a - b);
}
