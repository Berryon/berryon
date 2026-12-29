import {
  buildFalAngleInput,
  buildFalOrdinaryImageSubmission,
  FAL_RECRAFT_VECTORIZE_ENDPOINT,
  parseFalOrdinaryImageResult,
} from "@repo/generation-core";
import {
  ANGLE_MODEL_ID,
  KLING_V4_LONG_IMAGE_DELIVERY_MS,
  KLING_V4_LONG_IMAGE_MODEL_ID,
  MAX_UPLOAD_SIZE,
  MUSE_VIDEO_2_MODEL_ID,
  mediaKeyFromUrl,
  mediaReferenceSchema,
} from "@repo/shared";
import sharp from "sharp";
import {
  buildFalVideoRequest,
  calculateDimensions,
  downloadFalFile,
  downloadFalMedia,
  resolveAudioToUrl,
  resolveToUrl,
  resolveVideoToUrl,
} from "./fal-ai-utils";
import {
  assertFalVideoEditRequest,
  assertFalVideoRequest,
  falVideoEditSubmission,
} from "./fal-video-request";
import { downloadFalVideoResult, subscribeFalVideo } from "./fal-video-subscribe";
import type {
  AngleImageParams,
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
import { publicResources } from "./public-media-by-key";
import { readR2Bytes } from "./r2";
import { resolveUpstreamFalMediaUrl } from "./resolve-upstream-media-url";
import { unpackGeneratedArtwork } from "./unpack-generated-artwork";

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

async function detectImageMimeType(buffer: Buffer): Promise<string> {
  const format = await sharp(buffer)
    .metadata()
    .then((metadata) => metadata.format)
    .catch(() => undefined);
  return `image/${format ?? "png"}`;
}

export async function generateFalImages(
  params: GenerateImageParams,
): Promise<GenerateMultipleImagesResult> {
  ensureFalInitialized();

  const startTime = Date.now();
  const modelId = params.model || "nano-banana-2";
  const aspectRatio = params.aspectRatio || "1:1";
  const imageSize = params.imageSize || "1K";
  const numberOfImages = params.numberOfImages ?? 1;
  const first = params.referenceImages?.[0];
  const sourceKey =
    (modelId === "flux-3-image-klein" || modelId === "muse-image-2") &&
    aspectRatio === "auto" &&
    first
      ? mediaKeyFromUrl(mediaReferenceSchema.parse(first))
      : null;
  const official = sourceKey ? publicResources.get(sourceKey) : undefined;
  const sourceBytes =
    sourceKey && !official ? await readR2Bytes(sourceKey, MAX_UPLOAD_SIZE) : undefined;
  const firstReferenceSize =
    official?.width && official.height
      ? { width: official.width, height: official.height }
      : sourceBytes
        ? (await sharp(sourceBytes).metadata()).autoOrient
        : undefined;
  const imageUrls = params.referenceImages?.length
    ? await Promise.all(
        params.referenceImages.map((url, index) =>
          index === 0 && sourceBytes
            ? resolveUpstreamFalMediaUrl(url, "image", sourceBytes)
            : resolveToUrl(url),
        ),
      )
    : undefined;
  const { endpoint, input, mode } = buildFalOrdinaryImageSubmission({
    ...params,
    model: modelId,
    aspectRatio,
    imageSize,
    numberOfImages,
    referenceImages: imageUrls,
    firstReferenceSize,
  });
  const dimensions =
    input.image_size &&
    typeof input.image_size === "object" &&
    "width" in input.image_size &&
    "height" in input.image_size &&
    typeof input.image_size.width === "number" &&
    typeof input.image_size.height === "number"
      ? { width: input.image_size.width, height: input.image_size.height }
      : calculateDimensions(aspectRatio, imageSize);

  console.log("[fal.ai] Starting image generation", {
    model: modelId,
    falModel: endpoint,
    mode,
    aspectRatio,
    imageSize,
    width: params.width,
    height: params.height,
    quality: params.quality,
    numberOfImages,
    referenceImageCount: imageUrls?.length ?? 0,
  });

  const fal = getFalClient();
  const result = await fal.subscribe(endpoint, {
    input,
    timeout:
      modelId === KLING_V4_LONG_IMAGE_MODEL_ID
        ? KLING_V4_LONG_IMAGE_DELIVERY_MS
        : GENERATE_TIMEOUT_MS,
    onEnqueue: params.onProviderRequestId,
  });
  notifyProviderRequestId(params.onProviderRequestId, result.requestId);

  return downloadFalImages(result, modelId, dimensions, params.editableSvg, startTime);
}

export type FalResult = { data: unknown; requestId: string };

export async function downloadFalImages(
  result: FalResult,
  modelId: string,
  dimensions: { width: number; height: number } | undefined,
  editableSvg: boolean | undefined,
  startTime: number,
): Promise<GenerateMultipleImagesResult> {
  if (editableSvg) {
    const svg = (result.data as { svg?: { url?: string } })?.svg;
    if (!svg?.url || !/^https?:\/\/[^\s]+$/i.test(svg.url))
      throw new Error("Missing fal SVG artwork URL");
    const bytes = await downloadFalMedia(svg.url, "image:svg");
    const { layers } = await unpackGeneratedArtwork(bytes.toString("utf8"));
    const totalDurationMs = Date.now() - startTime;
    return {
      images: layers.map((layer) => ({ ...layer, durationMs: totalDurationMs })),
      totalDurationMs,
      providerRequestId: result.requestId,
    };
  }

  const images: GenerateImageResult[] = [];
  for (const img of parseFalOrdinaryImageResult(result.data)) {
    const buffer = await downloadFalMedia(img.sourceUrl, `image:${modelId}:${img.index}`);
    const size =
      img.width && img.height
        ? { width: img.width, height: img.height }
        : (dimensions ?? (await sharp(buffer).metadata()));
    images.push({
      imageData: buffer,
      width: img.width ?? size.width,
      height: img.height ?? size.height,
      mimeType: img.contentType ?? (await detectImageMimeType(buffer)),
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

export async function angleFalImage(params: AngleImageParams): Promise<GenerateImageResult> {
  const start = Date.now();
  const input = buildFalAngleInput({ ...params, imageData: await resolveToUrl(params.imageData) });
  const result = await getFalClient().subscribe(ANGLE_MODEL_ID, {
    input,
    timeout: GENERATE_TIMEOUT_MS,
    onEnqueue: params.onProviderRequestId,
  });
  notifyProviderRequestId(params.onProviderRequestId, result.requestId);
  return downloadFalAngle(result, input.image_size, start);
}

export async function downloadFalAngle(
  result: FalResult,
  size: AngleImageParams["outputSize"],
  start: number,
): Promise<GenerateImageResult> {
  const [image] = parseFalOrdinaryImageResult(result.data);
  const imageData = await downloadFalMedia(image.sourceUrl, "image:angle");
  const fallback = size ?? (await sharp(imageData).metadata());
  return {
    imageData,
    width: image.width ?? fallback.width,
    height: image.height ?? fallback.height,
    mimeType: image.contentType ?? "image/png",
    durationMs: Date.now() - start,
  };
}

// Background Removal (fal-ai/bria/background/remove)
// Docs: https://fal.ai/models/fal-ai/bria/background/remove/api
// Cost: $0.018/call, returns PNG with alpha channel preserved.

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
  const result = await fal.subscribe(FAL_REMOVE_BG_MODEL, {
    input: { image_url: imageUrl },
    timeout: REMOVE_BG_TIMEOUT_MS,
    onEnqueue: params.onProviderRequestId,
  });
  notifyProviderRequestId(params.onProviderRequestId, result.requestId);
  return downloadFalBackground(result, startTime);
}

export async function downloadFalBackground(
  result: FalResult,
  startTime: number,
): Promise<RemoveBackgroundResult> {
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
  const result = await fal.subscribe(FAL_RECRAFT_VECTORIZE_ENDPOINT, {
    input: { image_url: imageUrl },
    timeout: VECTORIZE_TIMEOUT_MS,
    onEnqueue: params.onProviderRequestId,
  });
  notifyProviderRequestId(params.onProviderRequestId, result.requestId);
  return downloadFalVector(result, startTime);
}

export async function downloadFalVector(
  result: FalResult,
  startTime: number,
): Promise<VectorizeImageResult> {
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

// Upscale (fal-ai/seedvr/upscale/image — SeedVR2)
// Docs: https://fal.ai/models/fal-ai/seedvr/upscale/image/api
// Cost: $0.001 per output megapixel. Pure super-resolution — preserves content.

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
  const result = await fal.subscribe(FAL_UPSCALE_MODEL, {
    input: {
      image_url: imageUrl,
      upscale_mode: "factor",
      upscale_factor: upscaleFactor,
      output_format: "png",
    },
    timeout: UPSCALE_TIMEOUT_MS,
    onEnqueue: params.onProviderRequestId,
  });
  notifyProviderRequestId(params.onProviderRequestId, result.requestId);
  return downloadFalUpscale(result, startTime);
}

export async function downloadFalUpscale(
  result: FalResult,
  startTime: number,
): Promise<UpscaleImageResult> {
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

async function stageVideoReferences(
  media: string[] = [],
  resolve: (url: string) => Promise<string>,
  batchSize: number,
): Promise<string[]> {
  const urls: string[] = [];
  for (let index = 0; index < media.length; index += batchSize) {
    urls.push(...(await Promise.all(media.slice(index, index + batchSize).map(resolve))));
  }
  return urls;
}

export async function generateFalVideo(params: GenerateVideoParams): Promise<GenerateVideoResult> {
  ensureFalInitialized();

  const startTime = Date.now();
  const modelId = params.model || "kling-v3-pro";
  assertFalVideoRequest(params);
  const referenceImages = params.referenceImages?.length
    ? params.referenceImages
    : params.referenceImage
      ? [params.referenceImage]
      : [];
  const [referenceImageUrls, startImageUrl, endImageUrl] = await Promise.all([
    stageVideoReferences(referenceImages, resolveToUrl, 3),
    params.startImage ? resolveToUrl(params.startImage) : undefined,
    params.endImage ? resolveToUrl(params.endImage) : undefined,
  ]);
  const referenceVideos = await stageVideoReferences(params.referenceVideos, resolveVideoToUrl, 1);
  const referenceAudios = await stageVideoReferences(
    params.referenceAudios,
    (url) => resolveAudioToUrl(url, modelId),
    modelId === MUSE_VIDEO_2_MODEL_ID ? 1 : 2,
  );

  const {
    endpoint: falEndpoint,
    mode,
    input,
  } = buildFalVideoRequest({
    ...params,
    referenceImageUrls,
    startImageUrl,
    endImageUrl,
    referenceVideos,
    referenceAudios,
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

  const result = await subscribeFalVideo(modelId, falEndpoint, input, params.onProviderRequestId);
  return downloadFalVideoResult(result.data, modelId, startTime, "generation", result.requestId);
}

export async function editFalVideo(params: EditVideoParams): Promise<GenerateVideoResult> {
  ensureFalInitialized();

  const startTime = Date.now();
  const modelId = params.model || "happy-horse";

  assertFalVideoEditRequest(params);
  const [videoUrl, referenceImageUrls] = await Promise.all([
    resolveVideoToUrl(params.videoUrl),
    Promise.all((params.referenceImages ?? []).map(resolveToUrl)),
  ]);

  const { endpoint: falEndpoint, input } = falVideoEditSubmission(
    params,
    videoUrl,
    referenceImageUrls,
  );

  console.log("[fal.ai] Starting video edit", {
    model: modelId,
    falEndpoint,
    resolution: params.resolution,
    referenceImageCount: referenceImageUrls.length,
  });

  const result = await subscribeFalVideo(modelId, falEndpoint, input, params.onProviderRequestId);
  return downloadFalVideoResult(result.data, modelId, startTime, "edit", result.requestId);
}
