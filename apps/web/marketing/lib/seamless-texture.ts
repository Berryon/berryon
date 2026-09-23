import { canvasToBlob, type ImageFormatMime } from "./image-tools";

const MAX_TILE_SIZE = 4096;
const MIN_TILE_SIZE = 256;

export function normalizeTileSize(value: number) {
  if (!Number.isFinite(value)) return 1024;
  return Math.min(MAX_TILE_SIZE, Math.max(MIN_TILE_SIZE, Math.round(value)));
}

export function getCenteredSquareCrop(width: number, height: number) {
  const size = Math.min(width, height);
  return { size, x: Math.max(0, (width - size) / 2), y: Math.max(0, (height - size) / 2) };
}

export async function createTileableTexture({
  image,
  size,
  format = "image/png",
}: {
  image: CanvasImageSource & { naturalHeight?: number; naturalWidth?: number };
  size: number;
  format?: ImageFormatMime;
}) {
  const sourceWidth = image.naturalWidth ?? 0;
  const sourceHeight = image.naturalHeight ?? 0;
  if (sourceWidth < 1 || sourceHeight < 1) throw new Error("INVALID_IMAGE");

  const outputSize = normalizeTileSize(size);
  const crop = getCenteredSquareCrop(sourceWidth, sourceHeight);
  const source = document.createElement("canvas");
  source.width = outputSize;
  source.height = outputSize;
  const sourceContext = source.getContext("2d");
  if (!sourceContext) throw new Error("CANVAS_CONTEXT_UNAVAILABLE");
  sourceContext.drawImage(
    image,
    crop.x,
    crop.y,
    crop.size,
    crop.size,
    0,
    0,
    outputSize,
    outputSize,
  );

  const output = document.createElement("canvas");
  output.width = outputSize;
  output.height = outputSize;
  const context = output.getContext("2d");
  if (!context) throw new Error("CANVAS_CONTEXT_UNAVAILABLE");
  const offset = Math.floor(outputSize / 2);
  for (const x of [-offset - outputSize, -offset, -offset + outputSize]) {
    for (const y of [-offset - outputSize, -offset, -offset + outputSize]) {
      context.drawImage(source, x, y);
    }
  }

  // ponytail: feather the unshifted centre over the exposed join; full synthesis stays with AI.
  const seamWidth = Math.max(8, Math.round(outputSize * 0.035));
  for (let delta = -seamWidth; delta <= seamWidth; delta += 2) {
    context.globalAlpha = 1 - Math.abs(delta) / seamWidth;
    context.drawImage(source, offset + delta, 0, 2, outputSize, offset + delta, 0, 2, outputSize);
    context.drawImage(source, 0, offset + delta, outputSize, 2, 0, offset + delta, outputSize, 2);
  }
  context.globalAlpha = 1;

  return canvasToBlob(output, format);
}
