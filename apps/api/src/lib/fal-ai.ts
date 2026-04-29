/**
 * fal.ai Image Generation Service
 * Wraps @fal-ai/client for models hosted on fal.ai (SeedDream, Flux, etc.)
 */

import { fal } from "@fal-ai/client";
import { env } from "../env";
import {
  buildFalInput,
  buildFalVideoEditRequest,
  buildFalVideoRequest,
  calculateDimensions,
  downloadFalFile,
  getFalEditEndpoint,
  getFalEndpoint,
  resolveToUrl,
  resolveVideoToUrl,
  withRetry,
} from "./fal-ai-utils";
import type {
  EditVideoParams,
  GenerateImageParams,
  GenerateImageResult,
  GenerateMultipleImagesResult,
  GenerateVideoParams,
  GenerateVideoResult,
  InpaintImageParams,
  RemoveBackgroundParams,
  RemoveBackgroundResult,
} from "./gemini-ai";
import type { UpscaleImageParams, UpscaleImageResult } from "./imagen-upscale";

// Map our video model IDs to fal.ai video endpoint IDs
// Kling v3 Pro: https://fal.ai/models/fal-ai/kling-video/v3/pro/text-to-video/llms.txt
// SeedDance v1.5 Pro: https://fal.ai/models/fal-ai/bytedance/seedance/v1.5/pro/text-to-video/llms.txt
// Nano Banana 2 Text-to-image: https://fal.ai/models/fal-ai/nano-banana-2/llms.txt
// Nano Banana 2 Image-to-image: https://fal.ai/models/fal-ai/nano-banana-2/edit/llms.txt
// Nano Banana Pro: https://fal.ai/models/fal-ai/nano-banana-pro/llms.txt
// nano-banana-2/edit: https://fal.ai/models/fal-ai/nano-banana-2/edit/llms.txt
let falInitialized = false;
function ensureFalInitialized(): void {
  if (falInitialized) return;
  if (!env.FAL_KEY) {
    throw new Error("fal.ai not configured. Please set FAL_KEY environment variable.");
  }
  fal.config({ credentials: env.FAL_KEY });
  falInitialized = true;
  console.log("[fal.ai] Client initialized");
}

export function isFalConfigured(): boolean {
  return !!env.FAL_KEY;
}

const GENERATE_TIMEOUT_MS = 600_000; // 10 minutes — gpt-image-2 and high-quality models can take 5+ minutes

export async function generateFalImages(
  params: GenerateImageParams,
): Promise<GenerateMultipleImagesResult> {
  ensureFalInitialized();

  const startTime = Date.now();
  const modelId = params.model || "nano-banana-2";
  const falEndpoint = getFalEndpoint(modelId); // throws if unknown model

  const aspectRatio = params.aspectRatio || "1:1";
  const imageSize = params.imageSize || "1K";
  const numberOfImages = params.numberOfImages || 1;
  const dimensions = calculateDimensions(aspectRatio, imageSize);
  const hasReferenceImages = params.referenceImages && params.referenceImages.length > 0;

  // Determine endpoint: edit (image-to-image) or text-to-image
  let endpoint = falEndpoint;
  let imageUrls: string[] | undefined;

  if (hasReferenceImages) {
    endpoint = getFalEditEndpoint(modelId); // throws if no edit endpoint
    imageUrls = await Promise.all(params.referenceImages!.map(resolveToUrl));
  }

  console.log("[fal.ai] Starting image generation", {
    model: modelId,
    falModel: endpoint,
    mode: hasReferenceImages ? "image-to-image" : "text-to-image",
    aspectRatio,
    imageSize,
    width: params.width,
    height: params.height,
    quality: params.quality,
    numberOfImages,
    referenceImageCount: imageUrls?.length ?? 0,
  });

  // Build model-specific input params
  const input = buildFalInput(
    modelId,
    params.prompt,
    aspectRatio,
    imageSize,
    numberOfImages,
    imageUrls,
    params.quality,
    params.width,
    params.height,
  );

  const result = await withRetry(
    () =>
      fal.subscribe(endpoint, {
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
  for (const [index, img] of data.images.entries()) {
    console.log("[fal.ai] Downloading generated image", {
      model: modelId,
      index,
      url: img.url,
      width: img.width,
      height: img.height,
      contentType: img.content_type,
    });

    const response = await downloadFalFile(img.url, `image:${modelId}:${index}`);
    if (!response.ok) {
      let responseSnippet = "";
      try {
        responseSnippet = (await response.text()).slice(0, 500);
      } catch {
        responseSnippet = "(failed to read response body)";
      }

      console.error("[fal.ai] Generated image download failed", {
        model: modelId,
        index,
        url: img.url,
        status: response.status,
        statusText: response.statusText,
        responseSnippet,
      });
      throw new Error(`Failed to download fal.ai image: ${response.status}`);
    }

    console.log("[fal.ai] Generated image download succeeded", {
      model: modelId,
      index,
      url: img.url,
      status: response.status,
      contentType: response.headers.get("content-type"),
      contentLength: response.headers.get("content-length"),
    });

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

const FAL_INPAINT_MODEL = "fal-ai/nano-banana-2/edit";
const INPAINT_TIMEOUT_MS = 600_000; // 10 minutes — match image generation

export async function inpaintFalImage(params: InpaintImageParams): Promise<GenerateImageResult> {
  ensureFalInitialized();

  const startTime = Date.now();

  // Upload image and mask to fal temporary storage if they are base64/data URLs
  const [imageUrl, maskUrl] = await Promise.all([
    resolveToUrl(params.imageData),
    resolveToUrl(params.maskData),
  ]);

  // Nano Banana 2 Edit has no mask parameter, but it's multimodal (Gemini).
  // Pass both images and instruct it that the second image is a mask.
  const inpaintPrompt = `The first image is the original. The second image is a mask where white areas indicate the region to edit. Edit ONLY the masked (white) region in the original image: ${params.prompt}. Keep everything outside the masked region exactly the same.`;

  console.log("[fal.ai] Starting inpainting", {
    model: FAL_INPAINT_MODEL,
    imageUrl: imageUrl.slice(0, 80),
    maskUrl: maskUrl.slice(0, 80),
  });

  const result = await withRetry(
    () =>
      fal.subscribe(FAL_INPAINT_MODEL, {
        input: {
          prompt: inpaintPrompt,
          image_urls: [imageUrl, maskUrl],
          aspect_ratio: "auto",
          output_format: "png",
        },
        timeout: INPAINT_TIMEOUT_MS,
      }),
    "inpaint",
  );

  const data = result.data as {
    images: Array<{ url: string; width?: number; height?: number; content_type?: string }>;
  };

  if (!data.images || data.images.length === 0) {
    throw new Error("No inpainted image returned from fal.ai");
  }

  const img = data.images[0];
  const response = await downloadFalFile(img.url, "inpaint");
  if (!response.ok) {
    throw new Error(`Failed to download fal.ai inpainted image: ${response.status}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());

  const durationMs = Date.now() - startTime;
  console.log("[fal.ai] Inpainting complete", { durationMs, imageSizeBytes: buffer.length });

  return {
    imageData: buffer,
    width: img.width || 1024,
    height: img.height || 1024,
    mimeType: img.content_type || "image/png",
    durationMs,
  };
}

// ---------------------------------------------------------------------------
// Background Removal (fal-ai/bria/background/remove)
// Docs: https://fal.ai/models/fal-ai/bria/background/remove/api
// Cost: $0.018/call, returns PNG with alpha channel preserved.
// ---------------------------------------------------------------------------

const FAL_REMOVE_BG_MODEL = "fal-ai/bria/background/remove";
const REMOVE_BG_TIMEOUT_MS = 120_000;

export async function removeFalBackground(
  params: RemoveBackgroundParams,
): Promise<RemoveBackgroundResult> {
  ensureFalInitialized();

  const startTime = Date.now();
  const imageUrl = await resolveToUrl(params.imageData);

  console.log("[fal.ai] Starting background removal", {
    model: FAL_REMOVE_BG_MODEL,
    imageUrl: imageUrl.slice(0, 80),
  });

  const result = await withRetry(
    () =>
      fal.subscribe(FAL_REMOVE_BG_MODEL, {
        input: { image_url: imageUrl },
        timeout: REMOVE_BG_TIMEOUT_MS,
      }),
    "removeBackground",
  );

  const data = result.data as {
    image?: { url: string; width?: number; height?: number; content_type?: string };
  };

  if (!data.image?.url) {
    throw new Error("No image returned from fal.ai background removal");
  }

  const response = await downloadFalFile(data.image.url, "remove-bg");
  if (!response.ok) {
    throw new Error(`Failed to download fal.ai background-removed image: ${response.status}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());

  const durationMs = Date.now() - startTime;
  console.log("[fal.ai] Background removal complete", {
    durationMs,
    imageSizeBytes: buffer.length,
  });

  return {
    imageData: buffer,
    mimeType: "image/png",
    width: data.image.width ?? 0,
    height: data.image.height ?? 0,
    durationMs,
  };
}

// ---------------------------------------------------------------------------
// Upscale (fal-ai/seedvr/upscale/image — SeedVR2)
// Docs: https://fal.ai/models/fal-ai/seedvr/upscale/image/api
// Cost: $0.001 per output megapixel. Pure super-resolution — preserves content.
// ---------------------------------------------------------------------------

const FAL_UPSCALE_MODEL = "fal-ai/seedvr/upscale/image";
const UPSCALE_TIMEOUT_MS = 180_000;

export async function upscaleFalImage(params: UpscaleImageParams): Promise<UpscaleImageResult> {
  ensureFalInitialized();

  const startTime = Date.now();
  const imageUrl = await resolveToUrl(params.imageData);
  const upscaleFactor = params.upscaleFactor === "x4" ? 4 : 2;

  console.log("[fal.ai] Starting upscale", {
    model: FAL_UPSCALE_MODEL,
    upscaleFactor,
    imageUrl: imageUrl.slice(0, 80),
  });

  const result = await withRetry(
    () =>
      fal.subscribe(FAL_UPSCALE_MODEL, {
        input: {
          image_url: imageUrl,
          upscale_mode: "factor",
          upscale_factor: upscaleFactor,
          output_format: "png",
        },
        timeout: UPSCALE_TIMEOUT_MS,
      }),
    `upscale(${params.upscaleFactor})`,
  );

  const data = result.data as {
    image?: { url: string; width?: number; height?: number; content_type?: string };
  };

  if (!data.image?.url) {
    throw new Error("No image returned from fal.ai upscale");
  }

  const response = await downloadFalFile(data.image.url, "upscale");
  if (!response.ok) {
    throw new Error(`Failed to download fal.ai upscaled image: ${response.status}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());

  const durationMs = Date.now() - startTime;
  console.log("[fal.ai] Upscale complete", {
    durationMs,
    imageSizeBytes: buffer.length,
    outputWidth: data.image.width,
    outputHeight: data.image.height,
  });

  return {
    imageData: buffer,
    mimeType: data.image.content_type || "image/png",
    durationMs,
  };
}

const VIDEO_GENERATE_TIMEOUT_MS = 1_200_000; // 20 minutes — fal video tasks frequently exceed 10min
type FalVideoData = { video: { url: string; content_type?: string; file_size?: number } };

async function subscribeFalVideo(
  modelId: string,
  falEndpoint: string,
  input: Record<string, unknown>,
  label: string,
): Promise<FalVideoData> {
  const result = await withRetry(
    () =>
      fal.subscribe(falEndpoint, {
        input,
        timeout: VIDEO_GENERATE_TIMEOUT_MS,
        logs: true,
        onQueueUpdate: (update) => {
          if (update.status === "IN_PROGRESS") {
            for (const log of update.logs || []) {
              console.log(`[fal.ai] ${modelId}:`, log.message);
            }
          }
        },
      }),
    label,
  );

  return result.data as FalVideoData;
}

async function downloadFalVideoResult(
  data: Partial<FalVideoData>,
  modelId: string,
  startTime: number,
  operation: "generation" | "edit",
): Promise<GenerateVideoResult> {
  if (!data.video?.url) {
    throw new Error("No video returned from fal.ai");
  }

  const response = await downloadFalFile(data.video.url, `video:${modelId}`);
  if (!response.ok) {
    throw new Error(`Failed to download fal.ai video: ${response.status}`);
  }
  const videoData = Buffer.from(await response.arrayBuffer());

  const durationMs = Date.now() - startTime;
  console.log(`[fal.ai] Video ${operation} complete`, {
    model: modelId,
    operation,
    durationMs,
    videoSizeBytes: videoData.length,
  });

  return {
    videoData,
    mimeType: data.video.content_type || "video/mp4",
    durationMs,
  };
}

export async function generateFalVideo(params: GenerateVideoParams): Promise<GenerateVideoResult> {
  ensureFalInitialized();

  const startTime = Date.now();
  const modelId = params.model || "kling-v3-pro";
  const referenceImages =
    params.referenceImages ?? (params.referenceImage ? [params.referenceImage] : []);
  const referenceImageUrls = await Promise.all(referenceImages.map(resolveToUrl));

  const {
    endpoint: falEndpoint,
    mode,
    input,
  } = buildFalVideoRequest({
    prompt: params.prompt,
    model: modelId,
    duration: params.duration,
    aspectRatio: params.aspectRatio,
    referenceImageUrls,
    resolution: params.resolution,
  });

  console.log("[fal.ai] Starting video generation", {
    model: modelId,
    falEndpoint,
    mode,
    duration: input.duration,
    aspectRatio: input.aspect_ratio,
    referenceImageCount: referenceImageUrls.length,
    resolution: input.resolution,
  });

  const data = await subscribeFalVideo(modelId, falEndpoint, input, `generateVideo(${modelId})`);
  return downloadFalVideoResult(data, modelId, startTime, "generation");
}

export async function editFalVideo(params: EditVideoParams): Promise<GenerateVideoResult> {
  ensureFalInitialized();

  const startTime = Date.now();
  const modelId = params.model || "happy-horse";

  const [videoUrl, referenceImageUrls] = await Promise.all([
    resolveVideoToUrl(params.videoUrl),
    Promise.all((params.referenceImages ?? []).map(resolveToUrl)),
  ]);

  const { endpoint: falEndpoint, input } = buildFalVideoEditRequest({
    prompt: params.prompt,
    model: modelId,
    videoUrl,
    resolution: params.resolution,
    referenceImageUrls,
  });

  console.log("[fal.ai] Starting video edit", {
    model: modelId,
    falEndpoint,
    resolution: input.resolution,
    referenceImageCount: referenceImageUrls.length,
  });

  const data = await subscribeFalVideo(modelId, falEndpoint, input, `editVideo(${modelId})`);
  return downloadFalVideoResult(data, modelId, startTime, "edit");
}
