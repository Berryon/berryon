import {
  buildImageToolFileName,
  getImageBaseName,
  getImageFormatExtension,
  type ImageFormatMime,
  renderImageBlob,
} from "./image-tools";

export interface BrowserImageInput {
  id: string;
  file: File;
  image: HTMLImageElement;
  objectUrl: string;
  width: number;
  height: number;
}

export interface BrowserImageOutput {
  id: string;
  fileName: string;
  blob: Blob;
  url: string | null;
  width?: number;
  height?: number;
  meta?: string;
  palette?: string[];
}

export interface CropOptions {
  aspectRatio: number | null;
  position: "bottom" | "center" | "left" | "right" | "top";
}

export interface ResizeOptions {
  width: number | null;
  height: number | null;
  scale: number;
  keepAspectRatio: boolean;
}

export interface SplitOptions {
  mode: "grid" | "height";
  targetHeight: number;
  rows: number;
  columns: number;
}

export interface SpriteSheetOptions {
  columns: number;
  layout: "grid" | "horizontal" | "vertical";
  padding: number;
}

type SpriteFrameSize = {
  height: number;
  width: number;
};

export interface TransformOptions {
  rotation: 0 | 90 | 180 | 270;
  flipHorizontal: boolean;
  flipVertical: boolean;
}

export const FAVICON_SIZES = [16, 32, 48, 180, 192, 512] as const;
const MAX_SPRITE_SHEET_PIXELS = 40_000_000;

export async function loadBrowserImageFiles(
  files: FileList | File[],
): Promise<BrowserImageInput[]> {
  const imageFiles = Array.from(files).filter((file) => file.type.startsWith("image/"));
  const results = await Promise.allSettled(imageFiles.map(loadBrowserImageFile));
  const loadedFiles: BrowserImageInput[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") loadedFiles.push(result.value);
  }
  const failure = results.find((result) => result.status === "rejected");
  if (failure) {
    for (const input of loadedFiles) revokeBrowserImageInput(input);
    throw failure.reason;
  }
  return loadedFiles;
}

export function revokeBrowserImageInput(input: BrowserImageInput): void {
  URL.revokeObjectURL(input.objectUrl);
}

export function revokeBrowserImageOutput(output: BrowserImageOutput): void {
  if (output.url) {
    URL.revokeObjectURL(output.url);
  }
}

export async function convertImage(
  input: BrowserImageInput,
  mimeType: ImageFormatMime,
  quality: number,
): Promise<BrowserImageOutput> {
  const blob = await renderImageBlob({
    image: input.image,
    sourceWidth: input.width,
    sourceHeight: input.height,
    outputWidth: input.width,
    outputHeight: input.height,
    mimeType,
    quality,
  });

  return createImageOutput(input, "converted", mimeType, blob, input.width, input.height);
}

export async function compressImage(
  input: BrowserImageInput,
  mimeType: ImageFormatMime,
  quality: number,
): Promise<BrowserImageOutput> {
  const blob = await renderImageBlob({
    image: input.image,
    sourceWidth: input.width,
    sourceHeight: input.height,
    outputWidth: input.width,
    outputHeight: input.height,
    mimeType,
    quality,
  });

  return createImageOutput(input, "compressed", mimeType, blob, input.width, input.height);
}

export async function cropImage(
  input: BrowserImageInput,
  options: CropOptions,
  mimeType: ImageFormatMime,
  quality: number,
): Promise<BrowserImageOutput> {
  const crop = calculateCropBox(input.width, input.height, options);
  const blob = await renderImageBlob({
    image: input.image,
    sourceX: crop.x,
    sourceY: crop.y,
    sourceWidth: crop.width,
    sourceHeight: crop.height,
    outputWidth: crop.width,
    outputHeight: crop.height,
    mimeType,
    quality,
  });

  return createImageOutput(input, "cropped", mimeType, blob, crop.width, crop.height);
}

export async function resizeImage(
  input: BrowserImageInput,
  options: ResizeOptions,
  mimeType: ImageFormatMime,
  quality: number,
): Promise<BrowserImageOutput> {
  const size = calculateResizeSize(input.width, input.height, options);
  const blob = await renderImageBlob({
    image: input.image,
    sourceWidth: input.width,
    sourceHeight: input.height,
    outputWidth: size.width,
    outputHeight: size.height,
    mimeType,
    quality,
  });

  return createImageOutput(input, "resized", mimeType, blob, size.width, size.height);
}

export async function transformImage(
  input: BrowserImageInput,
  options: TransformOptions,
  mimeType: ImageFormatMime,
  quality: number,
): Promise<BrowserImageOutput> {
  const rotated = options.rotation === 90 || options.rotation === 270;
  const outputWidth = rotated ? input.height : input.width;
  const outputHeight = rotated ? input.width : input.height;
  const canvas = document.createElement("canvas");
  canvas.width = outputWidth;
  canvas.height = outputHeight;

  const context = getCanvasContext(canvas);
  context.translate(outputWidth / 2, outputHeight / 2);
  context.rotate((options.rotation * Math.PI) / 180);
  context.scale(options.flipHorizontal ? -1 : 1, options.flipVertical ? -1 : 1);
  context.drawImage(input.image, -input.width / 2, -input.height / 2, input.width, input.height);

  const blob = await canvasToBlob(canvas, mimeType, quality);
  return createImageOutput(input, "transformed", mimeType, blob, outputWidth, outputHeight);
}

export async function splitImage(
  input: BrowserImageInput,
  options: SplitOptions,
  mimeType: ImageFormatMime,
  quality: number,
): Promise<BrowserImageOutput[]> {
  const parts = calculateSplitParts(input.width, input.height, options);
  const outputs: BrowserImageOutput[] = [];

  try {
    for (const part of parts) {
      const blob = await renderImageBlob({
        image: input.image,
        sourceX: part.x,
        sourceY: part.y,
        sourceWidth: part.width,
        sourceHeight: part.height,
        outputWidth: part.width,
        outputHeight: part.height,
        mimeType,
        quality,
      });
      const index = String(part.index).padStart(2, "0");
      outputs.push(
        createImageOutput(input, `part-${index}`, mimeType, blob, part.width, part.height),
      );
    }
  } catch (error) {
    for (const output of outputs) revokeBrowserImageOutput(output);
    throw error;
  }

  return outputs;
}

export async function createFaviconSet(input: BrowserImageInput): Promise<BrowserImageOutput[]> {
  const crop = calculateCropBox(input.width, input.height, { aspectRatio: 1, position: "center" });
  const outputs: BrowserImageOutput[] = [];

  try {
    for (const size of FAVICON_SIZES) {
      const blob = await renderImageBlob({
        image: input.image,
        sourceX: crop.x,
        sourceY: crop.y,
        sourceWidth: crop.width,
        sourceHeight: crop.height,
        outputWidth: size,
        outputHeight: size,
        mimeType: "image/png",
        quality: 1,
      });
      outputs.push(createImageOutput(input, `${size}x${size}`, "image/png", blob, size, size));
    }
  } catch (error) {
    for (const output of outputs) revokeBrowserImageOutput(output);
    throw error;
  }

  return outputs;
}

export async function extractPalette(input: BrowserImageInput): Promise<BrowserImageOutput> {
  const colors = getPaletteColors(input.image, input.width, input.height);
  const text = `${colors.join("\n")}\n`;
  const blob = new Blob([text], { type: "text/plain" });
  const fileName = `${getImageBaseName(input.file.name)}-palette.txt`;

  return {
    id: `${input.id}-palette`,
    fileName,
    blob,
    url: null,
    meta: `${colors.length} colors`,
    palette: colors,
  };
}

export function calculateSpriteSheetLayout(frames: SpriteFrameSize[], options: SpriteSheetOptions) {
  if (frames.length === 0) {
    throw new Error("SPRITE_FRAMES_REQUIRED");
  }

  const cellWidth = Math.max(...frames.map((frame) => frame.width));
  const cellHeight = Math.max(...frames.map((frame) => frame.height));
  const padding = Math.max(0, Math.min(256, Math.round(options.padding)));
  const columns =
    options.layout === "horizontal"
      ? frames.length
      : options.layout === "vertical"
        ? 1
        : Math.max(1, Math.min(frames.length, Math.round(options.columns)));
  const rows = Math.ceil(frames.length / columns);
  const width = columns * cellWidth + Math.max(0, columns - 1) * padding;
  const height = rows * cellHeight + Math.max(0, rows - 1) * padding;
  if (width > 16384 || height > 16384 || width * height > MAX_SPRITE_SHEET_PIXELS) {
    throw new Error("SPRITE_SHEET_TOO_LARGE");
  }

  return {
    cellHeight,
    cellWidth,
    columns,
    frames: frames.map((frame, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      return {
        height: frame.height,
        width: frame.width,
        x: column * (cellWidth + padding) + Math.floor((cellWidth - frame.width) / 2),
        y: row * (cellHeight + padding) + Math.floor((cellHeight - frame.height) / 2),
      };
    }),
    height,
    padding,
    rows,
    width,
  };
}

export async function createSpriteSheet(
  inputs: BrowserImageInput[],
  options: SpriteSheetOptions,
): Promise<BrowserImageOutput[]> {
  const plan = calculateSpriteSheetLayout(inputs, options);
  const canvas = document.createElement("canvas");
  canvas.width = plan.width;
  canvas.height = plan.height;
  const context = getCanvasContext(canvas);
  for (const [index, input] of inputs.entries()) {
    const frame = plan.frames[index];
    context.drawImage(input.image, frame.x, frame.y, frame.width, frame.height);
  }

  const imageBlob = await canvasToBlob(canvas, "image/png", 1);
  const imageFileName = "berryon-sprite-sheet.png";
  const manifest = {
    image: imageFileName,
    width: plan.width,
    height: plan.height,
    cellWidth: plan.cellWidth,
    cellHeight: plan.cellHeight,
    columns: plan.columns,
    rows: plan.rows,
    padding: plan.padding,
    frames: inputs.map((input, index) => ({
      index,
      name: input.file.name,
      frame: plan.frames[index],
      sourceSize: { width: input.width, height: input.height },
    })),
  };
  const manifestBlob = new Blob([`${JSON.stringify(manifest, null, 2)}\n`], {
    type: "application/json",
  });

  return [
    {
      id: "sprite-sheet-image",
      fileName: imageFileName,
      blob: imageBlob,
      url: URL.createObjectURL(imageBlob),
      width: plan.width,
      height: plan.height,
      meta: `${inputs.length} frames`,
    },
    {
      id: "sprite-sheet-manifest",
      fileName: "berryon-sprite-sheet.json",
      blob: manifestBlob,
      url: null,
      meta: `${inputs.length} frame coordinates`,
    },
  ];
}

function loadBrowserImageFile(file: File): Promise<BrowserImageInput> {
  const objectUrl = URL.createObjectURL(file);
  const image = new Image(); // cdn-image-ok: local blob URL from user upload

  return new Promise((resolve, reject) => {
    image.onload = () => {
      resolve({
        id: objectUrl,
        file,
        image,
        objectUrl,
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("IMAGE_LOAD_FAILED"));
    };
    image.src = objectUrl;
  });
}

function createImageOutput(
  input: BrowserImageInput,
  suffix: string,
  mimeType: ImageFormatMime,
  blob: Blob,
  width: number,
  height: number,
): BrowserImageOutput {
  return {
    id: `${input.id}-${suffix}-${getImageFormatExtension(mimeType)}`,
    fileName: buildImageToolFileName(input.file.name, suffix, mimeType),
    blob,
    url: URL.createObjectURL(blob),
    width,
    height,
  };
}

export function calculateCropBox(width: number, height: number, options: CropOptions) {
  if (!options.aspectRatio) {
    return { x: 0, y: 0, width, height };
  }

  const sourceRatio = width / height;
  const targetRatio = options.aspectRatio;
  const cropWidth = sourceRatio > targetRatio ? Math.round(height * targetRatio) : width;
  const cropHeight = sourceRatio > targetRatio ? height : Math.round(width / targetRatio);
  const extraX = width - cropWidth;
  const extraY = height - cropHeight;

  const x = { left: 0, right: extraX };
  const y = { top: 0, bottom: extraY };
  return {
    x: x[options.position as keyof typeof x] ?? Math.round(extraX / 2),
    y: y[options.position as keyof typeof y] ?? Math.round(extraY / 2),
    width: cropWidth,
    height: cropHeight,
  };
}

function calculateResizeSize(width: number, height: number, options: ResizeOptions) {
  const scale = Math.max(1, options.scale) / 100;
  const scaledWidth = Math.round(width * scale);
  const scaledHeight = Math.round(height * scale);
  const targetWidth = normalizeDimension(options.width) ?? scaledWidth;
  const targetHeight = normalizeDimension(options.height);

  if (!options.keepAspectRatio) {
    return {
      width: targetWidth,
      height: targetHeight ?? scaledHeight,
    };
  }

  if (targetHeight && !options.width) {
    return {
      width: Math.max(1, Math.round((targetHeight / height) * width)),
      height: targetHeight,
    };
  }

  return {
    width: targetWidth,
    height: Math.max(1, Math.round((targetWidth / width) * height)),
  };
}

function calculateSplitParts(width: number, height: number, options: SplitOptions) {
  if (options.mode === "grid") {
    const rows = Math.max(1, Math.round(options.rows));
    const columns = Math.max(1, Math.round(options.columns));
    const partWidth = Math.floor(width / columns);
    const partHeight = Math.floor(height / rows);

    return Array.from({ length: rows * columns }, (_, index) => {
      const row = Math.floor(index / columns);
      const column = index % columns;
      const x = column * partWidth;
      const y = row * partHeight;
      return {
        index: index + 1,
        x,
        y,
        width: column === columns - 1 ? width - x : partWidth,
        height: row === rows - 1 ? height - y : partHeight,
      };
    });
  }

  const targetHeight = Math.max(1, Math.round(options.targetHeight));
  const parts = [];
  let y = 0;
  let index = 1;
  while (y < height) {
    const partHeight = Math.min(targetHeight, height - y);
    parts.push({ index, x: 0, y, width, height: partHeight });
    y += partHeight;
    index += 1;
  }
  return parts;
}

function getPaletteColors(image: HTMLImageElement, width: number, height: number) {
  const canvas = document.createElement("canvas");
  const sampleSize = 64;
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const context = getCanvasContext(canvas);
  context.drawImage(image, 0, 0, width, height, 0, 0, sampleSize, sampleSize);
  const data = context.getImageData(0, 0, sampleSize, sampleSize).data;
  const buckets = new Map<string, number>();

  for (let index = 0; index < data.length; index += 4) {
    const alpha = data[index + 3];
    if (alpha < 48) continue;
    const r = Math.round(data[index] / 32) * 32;
    const g = Math.round(data[index + 1] / 32) * 32;
    const b = Math.round(data[index + 2] / 32) * 32;
    const color = rgbToHex(r, g, b);
    buckets.set(color, (buckets.get(color) ?? 0) + 1);
  }

  return [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([color]) => color);
}

function rgbToHex(r: number, g: number, b: number) {
  return `#${[r, g, b]
    .map((value) => Math.max(0, Math.min(255, value)).toString(16).padStart(2, "0"))
    .join("")}`;
}

function normalizeDimension(value: number | null) {
  return value && Number.isFinite(value) && value > 0 ? Math.round(value) : null;
}

function getCanvasContext(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("CANVAS_CONTEXT_UNAVAILABLE");
  }
  return context;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: ImageFormatMime,
  quality: number,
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
