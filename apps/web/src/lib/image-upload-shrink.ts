import { env } from "@/env";

const MAX_DIMENSION = 4096;
const MIN_SHORT_SIDE = 1024;
const MAX_CANVAS_SIDE = 16_384;
const TARGET_BYTES = 2 * 1024 * 1024;
const WORTH_IT = 0.8;
const QUALITIES = [0.92, 0.85] as const;
const ALPHA_ROWS = 512;

export function fitUploadSize(width: number, height: number) {
  const long = Math.max(width, height);
  const scale = Math.min(
    1,
    Math.max(MAX_DIMENSION / long, MIN_SHORT_SIDE / Math.min(width, height)),
  );
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export function isAnimatedImage(header: Uint8Array) {
  const text = String.fromCharCode(...header);
  return text.startsWith("GIF8") || text.includes("acTL") || text.slice(8, 40).includes("ANIM");
}

function hasTransparency(context: CanvasRenderingContext2D, width: number, height: number) {
  for (let top = 0; top < height; top += ALPHA_ROWS) {
    const { data } = context.getImageData(0, top, width, Math.min(ALPHA_ROWS, height - top));
    for (let index = 3; index < data.length; index += 4) if (data[index] < 255) return true;
  }
  return false;
}

export async function drawForUpload(file: File) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const size = fitUploadSize(bitmap.width, bitmap.height);
    if (Math.max(size.width, size.height) > MAX_CANVAS_SIDE) return null;
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d", { willReadFrequently: file.type !== "image/jpeg" });
    if (!context) return null;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    return {
      resized: size.width !== bitmap.width,
      transparent: file.type !== "image/jpeg" && hasTransparency(context, size.width, size.height),
      encode: (type: string, quality?: number) =>
        new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality)),
    };
  } finally {
    bitmap.close();
  }
}

export async function shrinkImageForUpload(
  file: File,
  { enabled = !env.VITE_SELF_HOST_MODE, draw = drawForUpload } = {},
): Promise<File> {
  if (!enabled || file.size <= TARGET_BYTES) return file;
  try {
    if (isAnimatedImage(new Uint8Array(await file.slice(0, 1024).arrayBuffer()))) return file;
    const drawn = await draw(file);
    if (!drawn || (drawn.transparent && !drawn.resized)) return file;
    const type = drawn.transparent ? "image/png" : "image/jpeg";
    let smaller = await drawn.encode(type, QUALITIES[0]);
    if (!drawn.transparent && smaller && smaller.size > TARGET_BYTES)
      smaller = await drawn.encode(type, QUALITIES[1]);
    if (smaller?.type !== type || smaller.size > file.size * WORTH_IT) return file;
    const name = `${file.name.replace(/\.[^.]*$/, "")}.${drawn.transparent ? "png" : "jpg"}`;
    return new File([smaller], name, { type, lastModified: file.lastModified });
  } catch {
    return file;
  }
}
