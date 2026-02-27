/**
 * fal.ai Image Generation Service
 * Wraps @fal-ai/client for models hosted on fal.ai (SeedDream, Flux, etc.)
 */

import { fal } from "@fal-ai/client";
import { validateEnv } from "../env";
import type {
  GenerateImageParams,
  GenerateImageResult,
  GenerateMultipleImagesResult,
} from "./gemini-ai";

// Map our model IDs to fal.ai endpoint IDs
const FAL_MODEL_MAP: Record<string, string> = {
  "nano-banana-2": "fal-ai/nano-banana-2",
  "seedream-4.5": "fal-ai/bytedance/seedream/v4.5/text-to-image",
};

// Map our aspect ratios to fal.ai image_size presets
const FAL_ASPECT_RATIO_MAP: Record<string, string> = {
  "1:1": "square",
  "3:2": "landscape_4_3", // closest fal.ai preset
  "2:3": "portrait_4_3",
  "3:4": "portrait_4_3",
  "4:3": "landscape_4_3",
  "4:5": "portrait_4_3",
  "5:4": "landscape_4_3",
  "9:16": "portrait_16_9",
  "16:9": "landscape_16_9",
};

const IMAGE_SIZE_PIXELS: Record<string, number> = {
  "0.5K": 512,
  "1K": 1024,
  "2K": 2048,
};

function calculateDimensions(
  aspectRatio: string,
  imageSize: string,
): { width: number; height: number } {
  const baseSize = IMAGE_SIZE_PIXELS[imageSize] || 1024;
  const [wRatio, hRatio] = aspectRatio.split(":").map(Number);
  if (!wRatio || !hRatio) {
    return { width: baseSize, height: baseSize };
  }
  if (wRatio >= hRatio) {
    return { width: baseSize, height: Math.round((baseSize * hRatio) / wRatio) };
  }
  return { width: Math.round((baseSize * wRatio) / hRatio), height: baseSize };
}

// Retry with exponential backoff for 429 errors
const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 2_000;

function is429Error(error: unknown): boolean {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return msg.includes("429") || msg.includes("too many requests") || msg.includes("rate limit");
  }
  return false;
}

async function withRetry<T>(fn: () => Promise<T>, label: string): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (!is429Error(error) || attempt === MAX_RETRIES) {
        throw error;
      }
      const backoff = INITIAL_BACKOFF_MS * 2 ** attempt;
      console.warn(
        `[fal.ai] ${label} hit 429, retrying in ${backoff}ms (attempt ${attempt + 1}/${MAX_RETRIES})`,
      );
      await new Promise((resolve) => setTimeout(resolve, backoff));
    }
  }
  throw lastError;
}

let falInitialized = false;
function ensureFalInitialized(): void {
  if (falInitialized) return;
  const env = validateEnv();
  if (!env.FAL_KEY) {
    throw new Error("fal.ai not configured. Please set FAL_KEY environment variable.");
  }
  fal.config({ credentials: env.FAL_KEY });
  falInitialized = true;
  console.log("[fal.ai] Client initialized");
}

export function isFalConfigured(): boolean {
  const env = validateEnv();
  return !!env.FAL_KEY;
}

/**
 * Build model-specific fal.ai input params.
 * - nano-banana-2: uses `aspect_ratio` (e.g. "1:1") and `resolution` (e.g. "1K")
 * - seedream-4.5: uses `image_size` presets (e.g. "square", "landscape_16_9")
 */
function buildFalInput(
  modelId: string,
  prompt: string,
  aspectRatio: string,
  imageSize: string,
  numberOfImages: number,
): Record<string, unknown> {
  if (modelId === "nano-banana-2") {
    return {
      prompt,
      aspect_ratio: aspectRatio,
      resolution: imageSize,
      num_images: numberOfImages,
      output_format: "png",
    };
  }
  // SeedDream and other models use image_size presets
  const falImageSize = FAL_ASPECT_RATIO_MAP[aspectRatio] || "square";
  return {
    prompt,
    image_size: falImageSize,
    num_images: numberOfImages,
  };
}

const GENERATE_TIMEOUT_MS = 120_000;

export async function generateFalImages(
  params: GenerateImageParams,
): Promise<GenerateMultipleImagesResult> {
  ensureFalInitialized();

  const startTime = Date.now();
  const modelId = params.model || "nano-banana-2";
  const falModelId = FAL_MODEL_MAP[modelId];
  if (!falModelId) {
    throw new Error(`Model ${modelId} is not supported by fal.ai provider`);
  }

  const aspectRatio = params.aspectRatio || "1:1";
  const imageSize = params.imageSize || "1K";
  const numberOfImages = params.numberOfImages || 1;
  const dimensions = calculateDimensions(aspectRatio, imageSize);

  console.log("[fal.ai] Starting image generation", {
    model: modelId,
    falModel: falModelId,
    aspectRatio,
    imageSize,
    numberOfImages,
  });

  // Build model-specific input params
  const input = buildFalInput(modelId, params.prompt, aspectRatio, imageSize, numberOfImages);

  const result = await withRetry(
    () =>
      fal.subscribe(falModelId, {
        input,
        timeout: GENERATE_TIMEOUT_MS,
      }),
    `generateImage(${modelId})`,
  );

  const data = result.data as {
    images: Array<{ url: string; width?: number; height?: number; content_type?: string }>;
  };

  // Download images as Buffers to match GenerateImageResult format
  const images: GenerateImageResult[] = [];
  for (const img of data.images) {
    const response = await fetch(img.url);
    if (!response.ok) {
      throw new Error(`Failed to download fal.ai image: ${response.status}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());

    images.push({
      imageData: buffer,
      width: img.width || dimensions.width,
      height: img.height || dimensions.height,
      mimeType: img.content_type || "image/png",
      durationMs: Date.now() - startTime,
    });
  }

  const totalDurationMs = Date.now() - startTime;
  console.log("[fal.ai] Image generation complete", {
    model: modelId,
    totalDurationMs,
    imageCount: images.length,
  });

  return { images, totalDurationMs };
}
