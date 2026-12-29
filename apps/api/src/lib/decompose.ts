/**
 * APIMart Seedream picks the layer count and returns cropped PNGs with placement metadata.
 * The Qwen lab baseline returns full-size layers, with background at index 0. Crop to the
 * visible alpha bounds and return source-relative fractions so the canvas can restore placement.
 */

import type { DecomposeProcessingMode } from "@repo/shared";
import sharp from "sharp";
import { ApimartImageGenerationAdapter } from "./apimart-image-adapter";
import { trimTransparentSubjectPng } from "./image-processing";
import { getActiveApimartCredentials, getFalClient } from "./media-byok-context";
import { DEFAULT_NUM_LAYERS, runQwenLayered } from "./replicate-decompose-adapter";
import { downloadSeedreamLayers, runSeedreamLayerize } from "./seedream-layerize-adapter";

const PIPELINE_TIMEOUT_MS = 300_000;

// SeedVR is Qwen's own super-resolution model on fal.ai. Qwen-Image-Layered
// outputs at its own 640-bucket resolution regardless of source size; we run
// the background layer through SeedVR at 1080p so the merged composite later
// has enough pixel density. Aspect ratio is preserved by fal.
const SEEDVR_ENDPOINT = "fal-ai/seedvr/upscale/image";
const SEEDVR_TARGET = "1080p";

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
    quality?: {
      alphaCoverage: number;
      bboxArea: number;
    };
    name?: string;
    description?: string;
  }>;
  totalDurationMs: number;
  providerRequestId?: string;
  strategy: "nano-banana-3" | "seedream-layerize" | "qwen-layered";
  timings: {
    decompositionMs: number;
    postprocessMs: number;
    backgroundUpscaleMs: number;
  };
}

export class DecomposeNoSubjectError extends Error {
  constructor(provider = "Layer decomposition provider") {
    super(`${provider} returned no layers`);
    this.name = "DecomposeNoSubjectError";
  }
}

export class DecomposeInpaintError extends Error {
  constructor(cause: unknown) {
    super(
      `Layer decomposition inference failed: ${cause instanceof Error ? cause.message : String(cause)}`,
      { cause },
    );
    this.name = "DecomposeInpaintError";
  }
}

async function fetchBuffer(url: string): Promise<Buffer> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (error) {
      lastError = error;
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 500));
      }
    }
  }
  throw new Error(
    `fetch ${url} failed after 3 attempts: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`,
  );
}

/**
 * Upscale a layer URL to 1080p-equivalent resolution via fal SeedVR, keeping
 * aspect ratio. Returns the fetched buffer of the upscaled image. If the
 * upscale call fails we fall back to the original URL so a flaky SR step
 * doesn't break the whole decompose.
 */
async function upscaleLayerTo1080p(
  layerUrl: string,
  onProviderRequestId?: (requestId: string) => void,
): Promise<{ buffer: Buffer; providerRequestId?: string }> {
  try {
    const fal = getFalClient();
    const result = await fal.subscribe(SEEDVR_ENDPOINT, {
      input: {
        image_url: layerUrl,
        upscale_mode: "target",
        target_resolution: SEEDVR_TARGET,
        output_format: "png",
      },
      onEnqueue: onProviderRequestId,
    });
    onProviderRequestId?.(result.requestId);
    const data = result.data as { image?: { url: string } };
    if (!data.image?.url) {
      throw new Error("SeedVR returned no image");
    }
    return { buffer: await fetchBuffer(data.image.url), providerRequestId: result.requestId };
  } catch (err) {
    console.warn("[decompose] background upscale failed, using original", err);
    return { buffer: await fetchBuffer(layerUrl) };
  }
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
): { x: number; y: number; w: number; h: number; visiblePixels: number } | null {
  if (channels < 4) return null;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let visiblePixels = 0;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width * channels;
    for (let x = 0; x < width; x++) {
      const alpha = raw[rowOffset + x * channels + 3];
      if (alpha > ALPHA_THRESHOLD) {
        visiblePixels += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < 0 || maxY < 0) return null;
  return {
    x: minX,
    y: minY,
    w: maxX - minX + 1,
    h: maxY - minY + 1,
    visiblePixels,
  };
}

/**
 * For a subject layer: scan alpha to find its tight bounding box, then crop
 * the PNG to that box. Returns the cropped PNG and a normalized bbox.
 *
 * For fully-empty layers (rare edge case), returns null so the caller can
 * drop the layer.
 */
async function cropLayerToContent(imageData: Buffer): Promise<{
  imageData: Buffer;
  bbox: LayerBoundingBox;
  quality: { alphaCoverage: number; bboxArea: number };
} | null> {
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
    quality: {
      alphaCoverage: pixelBbox.visiblePixels / (pixelBbox.w * pixelBbox.h),
      bboxArea: (pixelBbox.w * pixelBbox.h) / (info.width * info.height),
    },
  };
}

function normalizedSeedreamBbox(
  normalized: [number, number, number, number] | undefined,
): LayerBoundingBox | null {
  if (!normalized) return null;
  const [left, top, right, bottom] = normalized;
  const clamp = (value: number) => Math.max(0, Math.min(1, value / 1000));
  const x = clamp(left);
  const y = clamp(top);
  const rightEdge = clamp(right);
  const bottomEdge = clamp(bottom);
  if (rightEdge <= x || bottomEdge <= y) return null;
  return { x, y, w: rightEdge - x, h: bottomEdge - y };
}

/**
 * Nano Banana 3 layer decomposition via APIMart (`layer_decomposition: true`).
 * Index 0 is the reconstructed opaque background; indices 1..N are transparent
 * foreground layers trimmed tightly around their visible alpha bounds.
 */
export async function decomposeImageViaNanoBanana3(
  params: {
    imageUrl: string;
    prompt?: string;
    mode?: DecomposeProcessingMode;
    onProviderRequestId?: (requestId: string) => void;
  },
  recovery?: { requestId: string; deadlineMs: number },
): Promise<DecomposePipelineResult> {
  const start = Date.now();
  return withTimeout(
    (async () => {
      const { apiKey, baseUrl } = getActiveApimartCredentials();
      if (!apiKey) {
        throw new Error("APIMart is not configured. Please set APIMART_API_KEY.");
      }
      const adapter = new ApimartImageGenerationAdapter({ apiKey, baseUrl });
      const decompositionStartedAt = Date.now();
      let generated: Awaited<ReturnType<ApimartImageGenerationAdapter["decomposeImage"]>>;
      try {
        generated = recovery
          ? await adapter.downloadImages(recovery.requestId, start, recovery.deadlineMs)
          : await adapter.decomposeImage(params);
      } catch (error) {
        if (recovery) throw error;
        throw new DecomposeInpaintError(error);
      }
      const decompositionMs = Date.now() - decompositionStartedAt;
      if (generated.images.length === 0) {
        throw new DecomposeNoSubjectError("Nano Banana 3");
      }

      const postprocessStartedAt = Date.now();
      const processed = await Promise.all(
        generated.images.map(async (image, index) => {
          if (index === 0) {
            return {
              type: "background" as const,
              imageData: image.imageData,
              mimeType: image.mimeType,
              index: 0,
              bbox: { x: 0, y: 0, w: 1, h: 1 },
            };
          }
          const trimmed = await trimTransparentSubjectPng(image.imageData);
          if (trimmed.emptyAlpha) {
            return null;
          }
          return {
            type: "subject" as const,
            imageData: trimmed.data,
            mimeType: trimmed.mimeType,
            index,
            bbox: trimmed.trimmedBbox,
          };
        }),
      );
      const layers = processed
        .filter((layer): layer is NonNullable<typeof layer> => layer !== null)
        .map((layer, contiguousIndex) => ({
          ...layer,
          index: contiguousIndex,
        }));
      const postprocessMs = Date.now() - postprocessStartedAt;

      return {
        layers,
        strategy: "nano-banana-3",
        totalDurationMs: Date.now() - start,
        providerRequestId: generated.providerRequestId,
        timings: {
          decompositionMs,
          postprocessMs,
          backgroundUpscaleMs: 0,
        },
      };
    })(),
    recovery ? Math.max(0, recovery.deadlineMs - Date.now()) : PIPELINE_TIMEOUT_MS,
    "Nano Banana 3 layer decomposition pipeline",
  );
}

/**
 * Default production path: one Seedream call plus parallel asset downloads.
 * Seedream subject images are already tightly cropped; its normalized bbox
 * tells the canvas where to place each crop, so no alpha scan or extra
 * generation/upscale call is required.
 */
export async function decomposeImageViaApimart(
  params: {
    imageUrl: string;
    mode?: DecomposeProcessingMode;
    onProviderRequestId?: (requestId: string) => void;
  },
  recovery?: { requestId: string; deadlineMs: number },
): Promise<DecomposePipelineResult> {
  const start = Date.now();

  return withTimeout(
    (async () => {
      const decompositionStartedAt = Date.now();
      let seedream: Awaited<ReturnType<typeof runSeedreamLayerize>>;
      try {
        if (recovery) {
          const { apiKey, baseUrl } = getActiveApimartCredentials();
          if (!apiKey) throw new Error("Missing APIMart key");
          seedream = await downloadSeedreamLayers(
            baseUrl.replace(/\/+$/, ""),
            apiKey,
            recovery.requestId,
            recovery.deadlineMs,
          );
        } else seedream = await runSeedreamLayerize(params);
      } catch (error) {
        if (recovery) throw error;
        throw new DecomposeInpaintError(error);
      }
      const decompositionMs = Date.now() - decompositionStartedAt;

      if (seedream.layers.length === 0) {
        throw new DecomposeNoSubjectError("Seedream 5 Pro Layerize");
      }

      const postprocessStartedAt = Date.now();
      const downloaded = await Promise.all(
        seedream.layers.map(async (layer, position) => {
          const isBackground = layer.zIndex === 0 || position === 0;
          const bbox = isBackground
            ? { x: 0, y: 0, w: 1, h: 1 }
            : normalizedSeedreamBbox(layer.boundingBox?.normalized);
          if (!bbox) return null;

          return {
            type: isBackground ? ("background" as const) : ("subject" as const),
            imageData: await fetchBuffer(layer.url),
            mimeType: layer.contentType,
            index: layer.zIndex,
            bbox,
            ...(layer.name ? { name: layer.name } : {}),
            ...(layer.description ? { description: layer.description } : {}),
          };
        }),
      );
      const layers = downloaded.filter(
        (layer): layer is NonNullable<typeof layer> => layer !== null,
      );
      const postprocessMs = Date.now() - postprocessStartedAt;

      if (layers.length === 0) {
        throw new DecomposeNoSubjectError("Seedream 5 Pro Layerize");
      }

      return {
        layers,
        strategy: "seedream-layerize",
        totalDurationMs: Date.now() - start,
        providerRequestId: seedream.providerRequestId,
        timings: {
          decompositionMs,
          postprocessMs,
          backgroundUpscaleMs: 0,
        },
      };
    })(),
    recovery ? Math.max(0, recovery.deadlineMs - Date.now()) : PIPELINE_TIMEOUT_MS,
    "Seedream layerize pipeline",
  );
}

export async function decomposeImageViaQwen(params: {
  imageUrl: string;
  numLayers?: number;
  mode?: DecomposeProcessingMode;
  onProviderRequestId?: (requestId: string) => void;
}): Promise<DecomposePipelineResult> {
  const start = Date.now();

  return withTimeout(
    (async () => {
      let qwen: Awaited<ReturnType<typeof runQwenLayered>>;
      const decompositionStartedAt = Date.now();
      try {
        qwen = await runQwenLayered(params.imageUrl, params.numLayers ?? DEFAULT_NUM_LAYERS);
      } catch (err) {
        throw new DecomposeInpaintError(err);
      }

      if (qwen.layers.length === 0) {
        throw new DecomposeNoSubjectError();
      }
      const decompositionMs = Date.now() - decompositionStartedAt;

      // Fast mode returns Qwen's native background. Upscaling is
      // deliberately reserved for quality mode because it is a second remote
      // model call and does not improve semantic layer separation.
      const shouldUpscaleBackground = params.mode === "quality";
      let providerRequestId: string | undefined;
      let backgroundUpscaleMs = 0;
      const postprocessStartedAt = Date.now();
      const processed = await Promise.all(
        qwen.layers.map(async (layer, i) => {
          if (i === 0) {
            if (!shouldUpscaleBackground) {
              return {
                type: "background" as const,
                imageData: await fetchBuffer(layer.url),
                mimeType: layer.contentType,
                index: 0,
                bbox: { x: 0, y: 0, w: 1, h: 1 },
              };
            }

            const upscaleStartedAt = Date.now();
            const upscaled = await upscaleLayerTo1080p(layer.url, params.onProviderRequestId);
            backgroundUpscaleMs = Date.now() - upscaleStartedAt;
            providerRequestId = upscaled.providerRequestId;
            return {
              type: "background" as const,
              imageData: upscaled.buffer,
              mimeType: "image/png",
              index: 0,
              bbox: { x: 0, y: 0, w: 1, h: 1 },
            };
          }
          const fullBuf = await fetchBuffer(layer.url);
          const cropped = await cropLayerToContent(fullBuf);
          if (!cropped) return null;
          return {
            type: "subject" as const,
            imageData: cropped.imageData,
            mimeType: "image/png",
            index: i,
            bbox: cropped.bbox,
            quality: cropped.quality,
          };
        }),
      );
      const postprocessMs = Date.now() - postprocessStartedAt;

      const layers = processed.filter((l): l is NonNullable<typeof l> => l !== null);
      if (layers.length === 0) {
        throw new DecomposeNoSubjectError();
      }

      return {
        layers,
        strategy: "qwen-layered",
        totalDurationMs: Date.now() - start,
        timings: {
          decompositionMs,
          postprocessMs,
          backgroundUpscaleMs,
        },
        ...(providerRequestId ? { providerRequestId } : {}),
      };
    })(),
    PIPELINE_TIMEOUT_MS,
    "decompose pipeline",
  );
}
