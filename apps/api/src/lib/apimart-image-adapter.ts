import {
  buildApimartInpaintBody,
  buildApimartNanoBanana3DecomposeBody,
  buildApimartNanoBanana3UpscaleBody,
} from "@repo/generation-core";
import {
  APIMART_IMAGE_GENERATION_TIMEOUT_MS,
  APIMART_REQUEST_TIMEOUT_MS,
  buildKlingLongImageProviderBody,
  type DecomposeProcessingMode,
  GIF_DEFAULT_FRAME_COUNT,
  GIF_MAX_FRAME_COUNT,
  GIF_MIN_FRAME_COUNT,
  isValidGifFrameDuration,
  KLING_V4_LONG_IMAGE_DELIVERY_MS,
  KLING_V4_LONG_IMAGE_MODEL_ID,
  mediaReferenceSchema,
  NANO_BANANA_3_DELIVERY_MS,
  NANO_BANANA_3_MODEL_ID,
  validateGifAnimationBudget,
  validateGifFrameDimensions,
} from "@repo/shared";
import { resolveApimartMediaUrl } from "./apimart-media-upload";
import {
  ApimartApiError,
  ApimartTimeoutError,
  defaultProviderFetch,
  fetchWithTimeout,
  readTimedResponseBody,
  readTimedResponseJson,
} from "./apimart-provider-http";
import { prepareImage } from "./image-processing";

export { ApimartApiError, ApimartTimeoutError } from "./apimart-provider-http";

import {
  APIMART_IMAGE_MODEL_CONFIGS,
  type ApimartModelConfig,
  getApimartImageRequestError,
} from "./apimart-image-model-configs";
import type {
  GenerateImageParams,
  GenerateImageResult,
  GenerateMultipleImagesResult,
  InpaintImageParams,
  UpscaleImageParams,
  UpscaleImageResult,
} from "./generation-types";
import { parseRetryAfterMs, withProviderRateLimitRetry } from "./provider-retry";
import { resolveUpstreamImageUrl, resolveUpstreamReferenceUrl } from "./resolve-upstream-media-url";

const APIMART_DEFAULT_BASE_URL = "https://api.apimart.ai";
const DEFAULT_POLL_INTERVAL_MS = 2_000;
const DEFAULT_TIMEOUT_MS = APIMART_IMAGE_GENERATION_TIMEOUT_MS;
const DEFAULT_REQUEST_TIMEOUT_MS = APIMART_REQUEST_TIMEOUT_MS;

export interface ApimartImageGenerationBody {
  model: string;
  prompt?: string;
  task?: "upscale" | "svg";
  layer_decomposition?: boolean;
  mode?: "quality" | "fast";
  aspect_ratio?: string;
  size?: string;
  resolution?: string;
  n?: number;
  image_urls?: string[];
  quality?: string;
  mask_url?: string;
  output_format?: string;
  background?: "auto" | "transparent" | "opaque";
  frame_count?: number;
  frame_duration_ms?: number;
  skill?: "ecommerce" | "webpage";
  length?: "short" | "medium" | "long";
  image_with_roles?: Array<{ url: string; role: "style" | "subject" }>;
}

interface ApimartSubmitResponse {
  code?: number;
  data?: Array<{
    status?: string;
    task_id?: string;
  }>;
}

interface ApimartTaskResponse {
  code?: number;
  data?: {
    id?: string;
    status?: string;
    progress?: number;
    result?: {
      images?: Array<{ url?: string | string[]; expires_at?: number }>;
    };
    actual_time?: number;
    error?: {
      code?: number;
      message?: string;
      type?: string;
    };
  };
}

import type { ProviderFetch, ProviderFetchInit } from "./apimart-provider-http";

export interface ApimartImageGenerationAdapterOptions {
  apiKey: string;
  baseUrl?: string;
  fetch?: ProviderFetch;
  pollIntervalMs?: number;
  timeoutMs?: number;
  requestTimeoutMs?: number;
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getApimartModelConfig(modelId: string | undefined): ApimartModelConfig {
  const internalModel = modelId || "nano-banana-2";
  const config = APIMART_IMAGE_MODEL_CONFIGS[internalModel];
  if (!config) {
    throw new Error(`Model ${internalModel} is not supported by APIMart image adapter`);
  }
  return config;
}

export function canApimartExecuteModel(modelId: string): boolean {
  return modelId in APIMART_IMAGE_MODEL_CONFIGS;
}

function normalizeImageReference(image: string): string {
  if (image.startsWith("data:image/")) return image;
  return mediaReferenceSchema.parse(image);
}

export function buildApimartImageGenerationBody(
  params: GenerateImageParams,
): ApimartImageGenerationBody {
  const config = getApimartModelConfig(params.model);
  const requestError = getApimartImageRequestError(params);
  if (requestError) throw new ApimartApiError(requestError);
  const prompt = params.negativePrompt
    ? `${params.prompt}\n\nAvoid: ${params.negativePrompt}`
    : params.prompt;
  if (params.model === KLING_V4_LONG_IMAGE_MODEL_ID) {
    return buildKlingLongImageProviderBody({
      prompt: params.prompt,
      imageSize: params.imageSize,
      numberOfImages: params.numberOfImages,
      aspectRatio: params.aspectRatio,
      referenceImages: params.referenceImages,
      longImage: params.longImage,
      negativePrompt: params.negativePrompt,
      width: params.width,
      height: params.height,
      quality: params.quality,
      outputFormat: params.outputFormat,
    });
  }

  const body: ApimartImageGenerationBody = {
    model: config.model,
    prompt,
    n: params.numberOfImages || 1,
  };

  if (config.supportsQuality && params.quality) {
    body.quality = params.quality;
  }

  if (params.outputFormat === "gif") {
    return { ...body, ...buildApimartGifOutput(params, config) };
  }

  if (
    params.model === NANO_BANANA_3_MODEL_ID &&
    params.imageSize === "8K" &&
    (params.numberOfImages ?? 1) > 1
  ) {
    throw new ApimartApiError("Nano Banana 3 8K supports one image per request");
  }

  if (params.editableSvg) {
    if (params.model !== NANO_BANANA_3_MODEL_ID) {
      throw new ApimartApiError(
        `APIMart model ${params.model} does not support editable SVG output`,
      );
    }
    if ((params.numberOfImages ?? 1) > 1) {
      throw new ApimartApiError("Nano Banana 3 editable SVG mode supports one artwork per request");
    }
    body.task = "svg";
  }

  const resolution = getApimartResolution(params, config);
  if (resolution) {
    body.resolution = resolution;
  }

  const size = getApimartSize(params, config);
  if (config.fluxMode) {
    body.mode = config.fluxMode;
    body.output_format = "jpeg";
    body.resolution =
      params.imageSize === "4K" ? "16MP" : params.imageSize === "2K" ? "4MP" : "1MP";
    body.aspect_ratio = size ?? (params.referenceImages?.length ? "match_first_image" : "auto");
  } else if (params.model === "muse-image-2") {
    if (size) body.aspect_ratio = size;
  } else if (size) {
    body.size = size;
  }

  if (config.supportsBackground && params.background && !params.editableSvg) {
    body.background = params.background;
    if (params.background === "transparent") {
      body.output_format = "png";
    }
  }

  if (params.referenceImages?.length) {
    body.image_urls = params.referenceImages.map(normalizeImageReference);
  }

  return body;
}

/**
 * APIMart animates through the same generation endpoint with `output_format: "gif"`.
 * GIF is text-to-image only, one animation per request, and `size` must be explicit
 * pixel dimensions (never a ratio) that fit the sprite sheet budget.
 */
function buildApimartGifOutput(
  params: GenerateImageParams,
  config: ApimartModelConfig,
): Pick<
  ApimartImageGenerationBody,
  "size" | "output_format" | "frame_count" | "frame_duration_ms"
> {
  if (!config.supportsGif) {
    throw new ApimartApiError(`APIMart model ${params.model} does not support GIF output`);
  }
  if (params.referenceImages?.length) {
    throw new ApimartApiError("GIF output is not supported for image edits");
  }
  if ((params.numberOfImages ?? 1) !== 1) {
    throw new ApimartApiError("GIF output supports one animation per request");
  }

  const width = params.width ?? 512;
  const height = params.height ?? 512;
  const dimensionError = validateGifFrameDimensions(width, height);
  if (dimensionError) {
    throw new ApimartApiError(dimensionError);
  }

  const frameCount = params.frameCount ?? GIF_DEFAULT_FRAME_COUNT;
  if (
    !Number.isInteger(frameCount) ||
    frameCount < GIF_MIN_FRAME_COUNT ||
    frameCount > GIF_MAX_FRAME_COUNT
  ) {
    throw new ApimartApiError(
      `frameCount must be an integer between ${GIF_MIN_FRAME_COUNT} and ${GIF_MAX_FRAME_COUNT}`,
    );
  }
  const budgetError = validateGifAnimationBudget({ frameCount, height, width });
  if (budgetError) {
    throw new ApimartApiError(budgetError);
  }

  if (params.frameDurationMs !== undefined && !isValidGifFrameDuration(params.frameDurationMs)) {
    throw new ApimartApiError("frameDurationMs is outside the supported GIF duration range");
  }

  return {
    size: `${width}x${height}`,
    output_format: "gif",
    frame_count: frameCount,
    ...(params.frameDurationMs === undefined ? {} : { frame_duration_ms: params.frameDurationMs }),
  };
}

function getApimartSize(
  params: GenerateImageParams,
  config: ApimartModelConfig,
): string | undefined {
  if (config.useCustomDimensions && params.width && params.height) {
    return `${params.width}x${params.height}`;
  }

  const aspectRatio = params.aspectRatio || "1:1";
  if (aspectRatio === "auto") {
    return config.sendAutoSize ? "auto" : undefined;
  }

  return aspectRatio;
}

function getGptImage2Resolution(params: GenerateImageParams): "1k" | "2k" | "4k" {
  if (params.width && params.height) {
    const pixels = params.width * params.height;
    if (pixels <= 2_100_000) return "1k";
    if (pixels <= 5_300_000) return "2k";
    return "4k";
  }

  if (params.imageSize === "4K") return "4k";
  if (params.imageSize === "2K" || params.imageSize === "3K") return "2k";
  return "1k";
}

function getApimartResolution(
  params: GenerateImageParams,
  config: ApimartModelConfig,
): string | undefined {
  if (config.omitResolution) return undefined;
  if (config.useCustomDimensions) return getGptImage2Resolution(params);

  const resolution = params.imageSize ?? (params.model === "seedream-4.5" ? "2K" : "1K");
  return config.lowerCaseResolution ? resolution.toLowerCase() : resolution;
}

function getApiError(json: unknown): { code?: number; message: string; type?: string } | null {
  if (!isRecord(json) || !isRecord(json.error)) return null;
  const code = typeof json.error.code === "number" ? json.error.code : undefined;
  const message =
    typeof json.error.message === "string" ? json.error.message : "APIMart request failed";
  const type = typeof json.error.type === "string" ? json.error.type : undefined;
  return { code, message, type };
}

function parseSubmittedTaskId(json: unknown): string {
  const data = (json as ApimartSubmitResponse | null)?.data;
  const taskId = Array.isArray(data) ? data[0]?.task_id : undefined;
  if (!taskId) {
    throw new ApimartApiError("APIMart generation response did not include a task_id");
  }
  return taskId;
}

function extractCompletedImageUrls(task: ApimartTaskResponse["data"]): string[] {
  const images = task?.result?.images;
  if (!Array.isArray(images)) return [];

  return images.flatMap((image) => {
    if (Array.isArray(image.url)) {
      return image.url.filter((url): url is string => typeof url === "string" && url.length > 0);
    }
    return typeof image.url === "string" && image.url.length > 0 ? [image.url] : [];
  });
}

export class ApimartImageGenerationAdapter {
  private readonly baseUrl: string;
  private readonly fetch: ProviderFetch;
  private readonly pollIntervalMs: number;
  private readonly timeoutMs: number;
  private readonly requestTimeoutMs: number;

  constructor(private readonly options: ApimartImageGenerationAdapterOptions) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl || APIMART_DEFAULT_BASE_URL);
    this.fetch = options.fetch || defaultProviderFetch;
    this.pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  }

  async generateImages(params: GenerateImageParams): Promise<GenerateMultipleImagesResult> {
    const startTime = Date.now();
    if (
      params.referenceImages?.length &&
      (params.model === "kling-v4-image" || params.model === KLING_V4_LONG_IMAGE_MODEL_ID)
    ) {
      const deadlineMs =
        startTime +
        (params.model === KLING_V4_LONG_IMAGE_MODEL_ID
          ? Math.max(this.timeoutMs, KLING_V4_LONG_IMAGE_DELIVERY_MS)
          : this.timeoutMs);
      const referenceImages: string[] = [];
      for (const image of params.referenceImages) {
        referenceImages.push(
          await resolveApimartMediaUrl(image, "image", {
            baseUrl: this.baseUrl,
            apiKey: this.options.apiKey,
            requestJson: (url, init) => this.requestJson(url, init, deadlineMs),
          }),
        );
      }
      return this.generateSingleRequest({ ...params, referenceImages }, startTime);
    }
    const referenceImages = params.referenceImages?.length
      ? await Promise.all(params.referenceImages.map(resolveUpstreamReferenceUrl))
      : params.referenceImages;
    return this.generateSingleRequest({ ...params, referenceImages }, startTime);
  }

  async generateSvgArtwork(params: GenerateImageParams): Promise<{
    svgText: string;
    totalDurationMs: number;
    providerRequestId: string;
  }> {
    const startTime = Date.now();
    const referenceImages = params.referenceImages?.length
      ? await Promise.all(params.referenceImages.map(resolveUpstreamReferenceUrl))
      : params.referenceImages;
    const requestBody = buildApimartImageGenerationBody({
      ...params,
      model: NANO_BANANA_3_MODEL_ID,
      numberOfImages: 1,
      editableSvg: true,
      referenceImages,
    });
    const timeoutMs = Math.max(this.timeoutMs, NANO_BANANA_3_DELIVERY_MS);
    const deadlineMs = startTime + timeoutMs;
    const taskId = await this.submitGeneration(requestBody, deadlineMs);
    await params.onProviderRequestId?.(taskId);

    return this.downloadSvg(taskId, startTime, deadlineMs);
  }

  async downloadSvg(taskId: string, startTime: number, deadlineMs: number) {
    const task = await this.pollTask(taskId, deadlineMs);
    const urls = extractCompletedImageUrls(task);
    const svgUrl = urls.find((url) => /\.svg(?:$|[?#])/i.test(url)) ?? urls[0];
    if (!svgUrl) {
      throw new ApimartApiError(`APIMart task ${taskId} completed without SVG URL`);
    }

    const downloadTimeoutMs = Math.max(this.requestTimeoutMs, 120_000);
    const timed = await fetchWithTimeout(
      this.fetch,
      svgUrl,
      {
        method: "GET",
        headers: {
          "User-Agent": "Berryon/1.0 (+apimart-download)",
          Accept: "image/svg+xml,text/plain,*/*",
        },
      },
      {
        requestTimeoutMs: downloadTimeoutMs,
        deadlineMs,
        label: "APIMart SVG download",
      },
    );
    const response = timed.response;
    if (!response.ok) {
      timed.abort();
      throw new ApimartApiError(`Failed to download APIMart SVG: ${response.status}`);
    }
    const buffer = await readTimedResponseBody(timed, {
      requestTimeoutMs: downloadTimeoutMs,
      deadlineMs,
      label: "APIMart SVG download",
    });
    const svgText = Buffer.from(buffer).toString("utf8");
    if (!/<svg\b/i.test(svgText)) {
      throw new ApimartApiError(`APIMart task ${taskId} did not return a valid SVG document`);
    }

    return {
      svgText,
      totalDurationMs: Date.now() - startTime,
      providerRequestId: taskId,
    };
  }

  async inpaintImage(params: InpaintImageParams): Promise<GenerateImageResult> {
    const [imageData, maskData, referenceImages] = await Promise.all([
      resolveUpstreamImageUrl(params.imageData),
      resolveUpstreamImageUrl(params.maskData),
      params.referenceImages?.length
        ? Promise.all(params.referenceImages.map(resolveUpstreamReferenceUrl))
        : Promise.resolve(undefined),
    ]);
    const providerModel = params.providerModel ?? NANO_BANANA_3_MODEL_ID;
    const result = await this.generateSingleRequest(
      {
        prompt: params.prompt,
        model: providerModel === NANO_BANANA_3_MODEL_ID ? NANO_BANANA_3_MODEL_ID : undefined,
        aspectRatio: "auto",
        onProviderRequestId: params.onProviderRequestId,
      },
      Date.now(),
      buildApimartInpaintBody(
        { ...params, imageData, maskData, referenceImages },
        { providerModel },
      ),
    );
    return result.images[0];
  }

  async upscaleImage(params: UpscaleImageParams): Promise<UpscaleImageResult> {
    const startTime = Date.now();
    const targetResolution = params.targetResolution ?? "4K";
    const imageData = await resolveUpstreamImageUrl(params.imageData);
    const result = await this.generateSingleRequest(
      {
        prompt: "",
        model: NANO_BANANA_3_MODEL_ID,
        imageSize: targetResolution,
        aspectRatio: "auto",
        onProviderRequestId: params.onProviderRequestId,
      },
      startTime,
      buildApimartNanoBanana3UpscaleBody({ imageData, targetResolution }),
    );
    const image = result.images[0];
    return {
      imageData: image.imageData,
      mimeType: image.mimeType,
      durationMs: result.totalDurationMs,
      providerRequestId: result.providerRequestId,
    };
  }

  async decomposeImage(params: {
    imageUrl: string;
    prompt?: string;
    mode?: DecomposeProcessingMode;
    onProviderRequestId?: (requestId: string) => void;
  }): Promise<GenerateMultipleImagesResult> {
    const startTime = Date.now();
    const imageUrl = await resolveUpstreamImageUrl(params.imageUrl);
    return this.generateSingleRequest(
      {
        prompt: params.prompt ?? "",
        model: NANO_BANANA_3_MODEL_ID,
        imageSize: params.mode === "fast" ? "1K" : "2K",
        aspectRatio: "auto",
        onProviderRequestId: params.onProviderRequestId,
      },
      startTime,
      buildApimartNanoBanana3DecomposeBody({
        imageUrl,
        prompt: params.prompt,
        mode: params.mode,
      }),
    );
  }

  private async generateSingleRequest(
    params: GenerateImageParams,
    startTime: number,
    requestBody = buildApimartImageGenerationBody(params),
  ): Promise<GenerateMultipleImagesResult> {
    const longImage = params.model === KLING_V4_LONG_IMAGE_MODEL_ID;
    const nanoBanana3 = params.model === NANO_BANANA_3_MODEL_ID;
    const timeoutMs = longImage
      ? Math.max(this.timeoutMs, KLING_V4_LONG_IMAGE_DELIVERY_MS)
      : nanoBanana3
        ? Math.max(this.timeoutMs, NANO_BANANA_3_DELIVERY_MS)
        : this.timeoutMs;
    const deadlineMs = startTime + timeoutMs;
    const downloadTimeoutMs =
      longImage || (nanoBanana3 && params.imageSize === "8K") ? 120_000 : this.requestTimeoutMs;
    const taskId = await this.submitGeneration(requestBody, deadlineMs);
    await params.onProviderRequestId?.(taskId);

    return this.downloadImages(taskId, startTime, deadlineMs, downloadTimeoutMs);
  }

  async downloadImages(
    taskId: string,
    startTime: number,
    deadlineMs: number,
    downloadTimeoutMs = 120_000,
  ) {
    const task = await this.pollTask(taskId, deadlineMs);
    const imageUrls = extractCompletedImageUrls(task);
    if (imageUrls.length === 0) {
      throw new ApimartApiError(`APIMart task ${taskId} completed without image URLs`);
    }

    const images = await Promise.all(
      imageUrls.map((url, index) =>
        this.downloadImage(url, startTime, index, deadlineMs, downloadTimeoutMs),
      ),
    );

    return {
      images,
      totalDurationMs: Date.now() - startTime,
      providerRequestId: taskId,
    };
  }

  private async submitGeneration(
    body: ApimartImageGenerationBody,
    deadlineMs: number,
  ): Promise<string> {
    const json = await this.requestJson(
      `${this.baseUrl}/v1/images/generations`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.options.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
      deadlineMs,
    );
    return parseSubmittedTaskId(json);
  }

  private async pollTask(taskId: string, deadlineMs: number): Promise<ApimartTaskResponse["data"]> {
    const statusUrl = `${this.baseUrl}/v1/tasks/${encodeURIComponent(taskId)}?language=zh`;

    while (Date.now() <= deadlineMs) {
      const json = (await this.requestJson(
        statusUrl,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${this.options.apiKey}` },
        },
        deadlineMs,
      )) as ApimartTaskResponse;
      const task = json.data;
      if (!task) {
        throw new ApimartApiError(`APIMart status response did not include task data: ${taskId}`);
      }
      const status = task.status;

      if (status === "completed") return task;
      if (status === "failed") {
        const message = task.error?.message || `APIMart task ${taskId} failed`;
        throw new ApimartApiError(
          message,
          undefined,
          task.error?.code,
          task.error?.type,
          undefined,
          task.error,
        );
      }
      if (status === "cancelled") {
        throw new ApimartApiError(`APIMart task ${taskId} was cancelled`);
      }
      if (status && !["pending", "processing", "submitted"].includes(status)) {
        throw new ApimartApiError(`APIMart task ${taskId} returned unknown status: ${status}`);
      }

      await sleep(Math.min(this.pollIntervalMs, Math.max(0, deadlineMs - Date.now())));
    }

    throw new ApimartTimeoutError(`APIMart task ${taskId} timed out after ${this.timeoutMs}ms`);
  }

  private async downloadImage(
    url: string,
    startTime: number,
    index: number,
    deadlineMs: number,
    requestTimeoutMs = this.requestTimeoutMs,
  ): Promise<GenerateImageResult> {
    const timed = await fetchWithTimeout(
      this.fetch,
      url,
      {
        method: "GET",
        headers: {
          "User-Agent": "Berryon/1.0 (+apimart-download)",
          Accept: "image/*,*/*",
        },
      },
      {
        requestTimeoutMs,
        deadlineMs,
        label: `APIMart image download ${index}`,
      },
    );
    const response = timed.response;
    if (!response.ok) {
      timed.abort();
      throw new ApimartApiError(`Failed to download APIMart image ${index}: ${response.status}`);
    }

    const buffer = await readTimedResponseBody(timed, {
      requestTimeoutMs,
      deadlineMs,
      label: `APIMart image download ${index}`,
    });

    if (deadlineMs - Date.now() <= 0) {
      throw new ApimartTimeoutError(`APIMart image ${index} timed out before decode`);
    }
    const image = await prepareImage(Buffer.from(buffer));
    if (deadlineMs - Date.now() <= 0) {
      throw new ApimartTimeoutError(`APIMart image ${index} timed out after decode`);
    }

    return {
      imageData: image.data,
      width: image.info.width,
      height: image.info.height,
      mimeType: image.mimeType,
      durationMs: Date.now() - startTime,
    };
  }

  private async requestJson(
    url: string,
    init: ProviderFetchInit,
    deadlineMs: number,
  ): Promise<unknown> {
    return withProviderRateLimitRetry(
      async () => {
        const timed = await fetchWithTimeout(this.fetch, url, init, {
          requestTimeoutMs: this.requestTimeoutMs,
          deadlineMs,
          label: `APIMart ${init.method ?? "GET"} ${new URL(url).pathname}`,
        });
        const response = timed.response;
        const json = await readTimedResponseJson(timed, {
          requestTimeoutMs: this.requestTimeoutMs,
          deadlineMs,
          label: `APIMart ${init.method ?? "GET"} ${new URL(url).pathname}`,
        });
        const apiError = getApiError(json);
        if (!response.ok || apiError) {
          const message =
            apiError?.message || `APIMart request failed with HTTP ${response.status}`;
          throw new ApimartApiError(
            message,
            response.status,
            apiError?.code,
            apiError?.type,
            parseRetryAfterMs(response.headers.get("retry-after"), message),
          );
        }
        return json;
      },
      {
        label: `APIMart ${init.method ?? "GET"} ${new URL(url).pathname}`,
        deadlineMs,
        retryStatusRead: init.method === "GET",
      },
    );
  }
}
