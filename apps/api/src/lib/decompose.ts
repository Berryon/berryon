/**
 * Layer decomposition pipeline, powered by Qwen-Image-Layered (via Replicate).
 *
 * Qwen-Image-Layered is an end-to-end RGBA-VAE diffusion model: one call,
 * N semantically disentangled layers with backgrounds inpainted. Replicate
 * keeps the model warm so we can run this synchronously (~12s per call).
 *
 * Output ordering (per Replicate model contract): index 0 is the background,
 * indices 1..N are foreground layers stacked above it.
 *
 * Qwen returns each layer at the source image's full resolution — most of
 * each subject layer is transparent. We post-process by scanning the alpha
 * channel to find the bounding box of visible content, then crop the PNG so
 * the final R2 asset is a tight rectangle around the subject. The bbox is
 * returned as fractions of the source image so the frontend can place each
 * layer back in its original position without knowing source pixel sizes.
 */

import sharp from "sharp";
import { DEFAULT_NUM_LAYERS, runQwenLayered } from "./replicate-decompose-adapter";

const PIPELINE_TIMEOUT_MS = 60_000;

export interface LayerBoundingBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DecomposePipelineResult {
  layers: Array<{
    type: "background" | "subject";
    imageData: Buffer;
    mimeType: string;
    /** 0 = background, 1..N = subjects in front-to-back order. */
    index: number;
    /**
     * Visible-content bbox, normalized to [0, 1] relative to the source image.
     * Background layer is always the full image ({ x:0, y:0, w:1, h:1 }).
     */
    bbox: LayerBoundingBox;
  }>;
  totalDurationMs: number;
}

export class DecomposeNoSubjectError extends Error {
  constructor() {
    super("Qwen-Image-Layered returned no layers");
    this.name = "DecomposeNoSubjectError";
  }
}

export class DecomposeInpaintError extends Error {
  constructor(cause: unknown) {
    super(
      `Layer decomposition inference failed: ${cause instanceof Error ? cause.message : String(cause)}`,
    );
    this.name = "DecomposeInpaintError";
  }
}

async function fetchBuffer(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch ${url} failed: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label} timed out after ${ms} ms`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

// Qwen-Image-Layered leaks very low alpha noise (1-15) into regions that
// should be fully transparent — diffusion-model artifact. Those pixels are
// invisible to the eye but inflate the bbox if we threshold too low.
// 32 cleanly rejects the noise; measurements show the tight content bbox
// stabilizes from threshold=16 upward.
const ALPHA_THRESHOLD = 32;

/**
 * Scan the alpha channel to find the tight bounding box of pixels with
 * alpha > ALPHA_THRESHOLD. Returns null if the layer is effectively empty.
 */
function scanAlphaBbox(
  raw: Buffer,
  width: number,
  height: number,
  channels: number,
): { x: number; y: number; w: number; h: number } | null {
  if (channels < 4) return null;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width * channels;
    for (let x = 0; x < width; x++) {
      const alpha = raw[rowOffset + x * channels + 3];
      if (alpha > ALPHA_THRESHOLD) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < 0 || maxY < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/**
 * For a subject layer: scan alpha to find its tight bounding box, then crop
 * the PNG to that box. Returns the cropped PNG and a normalized bbox.
 *
 * For fully-empty layers (rare edge case), returns null so the caller can
 * drop the layer.
 */
async function cropLayerToContent(
  imageData: Buffer,
): Promise<{ imageData: Buffer; bbox: LayerBoundingBox } | null> {
  const { data, info } = await sharp(imageData)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pixelBbox = scanAlphaBbox(data, info.width, info.height, info.channels);
  if (!pixelBbox) return null;

  const cropped = await sharp(imageData)
    .extract({
      left: pixelBbox.x,
      top: pixelBbox.y,
      width: pixelBbox.w,
      height: pixelBbox.h,
    })
    .png()
    .toBuffer();

  return {
    imageData: cropped,
    bbox: {
      x: pixelBbox.x / info.width,
      y: pixelBbox.y / info.height,
      w: pixelBbox.w / info.width,
      h: pixelBbox.h / info.height,
    },
  };
}

export async function decomposeImageViaFal(params: {
  imageUrl: string;
  numLayers?: number;
}): Promise<DecomposePipelineResult> {
  const start = Date.now();

  return withTimeout(
    (async () => {
      let qwen: Awaited<ReturnType<typeof runQwenLayered>>;
      try {
        qwen = await runQwenLayered(params.imageUrl, params.numLayers ?? DEFAULT_NUM_LAYERS);
      } catch (err) {
        throw new DecomposeInpaintError(err);
      }

      if (qwen.layers.length === 0) {
        throw new DecomposeNoSubjectError();
      }

      // Replicate contract: index 0 of the output array is the background.
      // The background stays at full size (bbox covers the whole image);
      // subject layers get cropped to their visible content.
      const processed = await Promise.all(
        qwen.layers.map(async (layer, i) => {
          const fullBuf = await fetchBuffer(layer.url);
          if (i === 0) {
            return {
              type: "background" as const,
              imageData: fullBuf,
              mimeType: layer.contentType,
              index: 0,
              bbox: { x: 0, y: 0, w: 1, h: 1 },
            };
          }
          const cropped = await cropLayerToContent(fullBuf);
          if (!cropped) return null;
          return {
            type: "subject" as const,
            imageData: cropped.imageData,
            mimeType: "image/png",
            index: i,
            bbox: cropped.bbox,
          };
        }),
      );

      const layers = processed.filter((l): l is NonNullable<typeof l> => l !== null);
      if (layers.length === 0) {
        throw new DecomposeNoSubjectError();
      }

      return {
        layers,
        totalDurationMs: Date.now() - start,
      };
    })(),
    PIPELINE_TIMEOUT_MS,
    "decompose pipeline",
  );
}
