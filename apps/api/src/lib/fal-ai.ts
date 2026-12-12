import { FAL_RECRAFT_VECTORIZE_ENDPOINT } from "@repo/generation-core";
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
import { downloadFalVideoResult, subscribeFalVideo } from "./fal-video-subscribe";
import type {
  EditVideoParams,
  GenerateImageParams,
  GenerateImageResult,
  GenerateMultipleImagesResult,
  GenerateVideoParams,
  GenerateVideoResult,
  RemoveBackgroundParams,
  RemoveBackgroundResult,
  UpscaleImageParams,
  UpscaleImageResult,
  VectorizeImageParams,
  VectorizeImageResult,
} from "./generation-types";
import { getActiveFalApiKey, getFalClient } from "./media-byok-context";
import { sanitizeServerSvgDocument } from "./nb3-svg-unpack";

export { expandFalImage } from "./fal-expand-image";

export function ensureFalInitialized(): void {
  getFalClient();
}

export function isFalConfigured(): boolean {
  return Boolean(getActiveFalApiKey());
}

const GENERATE_TIMEOUT_MS = 600_000; // 10 minutes — gpt-image-2 and high-quality models can take 5+ minutes

function notifyProviderRequestId(
  callback: ((requestId: string) => void) | undefined,
  requestId: string | undefined,
) {
  if (!requestId) return;
  callback?.(requestId);
}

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
    params.outputFormat,
    params.frameCount,
    params.frameDurationMs,
  );

  const fal = getFalClient();
  const result = await withRetry(
    () =>
      fal.subscribe(endpoint, {
        input,
        timeout: GENERATE_TIMEOUT_MS,
        onEnqueue: params.onProviderRequestId,
      }),
    `generateImage(${modelId})`,
  );
  notifyProviderRequestId(params.onProviderRequestId, result.requestId);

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

  return { images, totalDurationMs, providerRequestId: result.requestId };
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

  const fal = getFalClient();
  const result = await withRetry(
    () =>
      fal.subscribe(FAL_REMOVE_BG_MODEL, {
        input: { image_url: imageUrl },
        timeout: REMOVE_BG_TIMEOUT_MS,
        onEnqueue: params.onProviderRequestId,
      }),
    "removeBackground",
  );
  notifyProviderRequestId(params.onProviderRequestId, result.requestId);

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
    providerRequestId: result.requestId,
  };
}

const VECTORIZE_TIMEOUT_MS = 120_000;

export async function vectorizeFalImage(
  params: VectorizeImageParams,
): Promise<VectorizeImageResult> {
  ensureFalInitialized();

  const startTime = Date.now();
  const imageUrl = await resolveToUrl(params.imageData);

  const fal = getFalClient();
  const result = await withRetry(
    () =>
      fal.subscribe(FAL_RECRAFT_VECTORIZE_ENDPOINT, {
        input: { image_url: imageUrl },
        timeout: VECTORIZE_TIMEOUT_MS,
        onEnqueue: params.onProviderRequestId,
      }),
    "vectorizeImage",
  );
  notifyProviderRequestId(params.onProviderRequestId, result.requestId);

  const data = result.data as {
    image?: { url: string; content_type?: string };
  };

  if (!data.image?.url) {
    throw new Error("No SVG returned from fal.ai vectorize");
  }

  const response = await downloadFalFile(data.image.url, "vectorize");
  if (!response.ok) {
    throw new Error(`Failed to download fal.ai vectorized SVG: ${response.status}`);
  }
  const rawSvg = await response.text();
  const sanitized = sanitizeServerSvgDocument(rawSvg);

  return {
    imageData: Buffer.from(sanitized.svgText, "utf8"),
    mimeType: "image/svg+xml",
    width: sanitized.width,
    height: sanitized.height,
    durationMs: Date.now() - startTime,
    providerRequestId: result.requestId,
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

  const fal = getFalClient();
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
        onEnqueue: params.onProviderRequestId,
      }),
    `upscale(${params.upscaleFactor})`,
  );
  notifyProviderRequestId(params.onProviderRequestId, result.requestId);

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
    providerRequestId: result.requestId,
  };
}

export async function generateFalVideo(params: GenerateVideoParams): Promise<GenerateVideoResult> {
  ensureFalInitialized();

  const startTime = Date.now();
  const modelId = params.model || "kling-v3-pro";
  const referenceImages =
    params.referenceImages ?? (params.referenceImage ? [params.referenceImage] : []);
  const [referenceImageUrls, startImageUrl, endImageUrl] = await Promise.all([
    Promise.all(referenceImages.map(resolveToUrl)),
    params.startImage ? resolveToUrl(params.startImage) : Promise.resolve(undefined),
    params.endImage ? resolveToUrl(params.endImage) : Promise.resolve(undefined),
  ]);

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
    startImageUrl,
    endImageUrl,
    resolution: params.resolution,
    generateAudio: params.generateAudio,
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

  const result = await subscribeFalVideo(
    modelId,
    falEndpoint,
    input,
    `generateVideo(${modelId})`,
    params.onProviderRequestId,
  );
  return downloadFalVideoResult(result.data, modelId, startTime, "generation", result.requestId);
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

  const result = await subscribeFalVideo(
    modelId,
    falEndpoint,
    input,
    `editVideo(${modelId})`,
    params.onProviderRequestId,
  );
  return downloadFalVideoResult(result.data, modelId, startTime, "edit", result.requestId);
}
