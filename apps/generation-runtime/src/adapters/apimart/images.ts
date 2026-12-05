import { buildApimartInpaintBody } from "@repo/generation-core";
import {
  buildKlingLongImageProviderBody,
  GIF_DEFAULT_FRAME_COUNT,
  GIF_MAX_FRAME_COUNT,
  GIF_MIN_FRAME_COUNT,
  isValidGifFrameDuration,
  KLING_V4_LONG_IMAGE_MODEL_ID,
  validateGifAnimationBudget,
  validateGifFrameDimensions,
} from "@repo/shared";
import type {
  PreparedAttempt,
  ProviderPort,
  ProviderStatusObservation,
  WorkflowTaskRecord,
} from "../../workflow/contracts";
import { readCompiledSubmission } from "../execution-spec";
import { requireDirectImageUrl } from "../input-preparation";
import {
  APIMART_SUBMIT_TIMEOUT_MS,
  type ApimartWebhookUrl,
  apimartSubmissionFailure,
  apimartTaskFailure,
  readApimartText,
  requestApimart,
  withApimartWebhook,
} from "./http";
export const APIMART_IMAGE_GENERATIONS_ENDPOINT = "v1/images/generations";
export const APIMART_DEFAULT_BASE_URL = "https://api.apimart.ai";
export const APIMART_MAX_RESPONSE_BYTES = 128 * 1024;
export const APIMART_DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
type ApimartModelConfig = {
  model: string;
  supportsQuality?: boolean;
  /** Text-to-image GIF output through `output_format: "gif"`. */
  supportsGif?: boolean;
  omitResolution?: boolean;
  lowerCaseResolution?: boolean;
  useCustomDimensions?: boolean;
  sendAutoSize?: boolean;
};
export const APIMART_IMAGE_MODEL_CONFIGS = {
  "nano-banana-2": { model: "gemini-3.1-flash-image-preview" },
  "nano-banana-pro": { model: "gemini-3-pro-image-preview" },
  "seedream-5-lite": { model: "doubao-seedream-5-0-lite" },
  "seedream-5-pro": { model: "doubao-seedream-5-0-pro" },
  "seedream-5.5": { model: "seedream-5-5" },
  "kling-v4-image": { model: "kling-v4-image", sendAutoSize: true },
  "flux-2-pro": { model: "flux-2-pro" },
  "flux-3-image-klein": { model: "flux-3-image-klein", lowerCaseResolution: true },
  "gpt-image-1.5": {
    model: "gpt-image-1.5-official",
    supportsQuality: true,
    omitResolution: true,
  },
  "gpt-image-2.5-flare": {
    model: "gpt-image-2.5-flare",
    supportsQuality: true,
    lowerCaseResolution: true,
    useCustomDimensions: true,
    sendAutoSize: true,
  },
  "gpt-image-2.5-sunburst": {
    model: "gpt-image-2.5-sunburst",
    supportsQuality: true,
    lowerCaseResolution: true,
    useCustomDimensions: true,
    sendAutoSize: true,
  },
  "gpt-image-2.6-flare": {
    model: "gpt-image-2.6-flare",
    supportsQuality: true,
    supportsGif: true,
    lowerCaseResolution: true,
    useCustomDimensions: true,
    sendAutoSize: true,
  },
  "gpt-image-2.6-sunburst": {
    model: "gpt-image-2.6-sunburst",
    supportsQuality: true,
    supportsGif: true,
    lowerCaseResolution: true,
    useCustomDimensions: true,
    sendAutoSize: true,
  },
  "gpt-image-2": {
    model: "gpt-image-2-official",
    supportsQuality: true,
    lowerCaseResolution: true,
    useCustomDimensions: true,
    sendAutoSize: true,
  },
  "kling-v4-long-image": { model: "kling-v4-long-image" },
} as const satisfies Record<string, ApimartModelConfig>;
type ApimartImageModel = keyof typeof APIMART_IMAGE_MODEL_CONFIGS;
type RecordValue = Record<string, unknown>;
type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
export type ApimartImageGenerationBody = {
  model: string;
  prompt: string;
  size?: string;
  resolution?: string;
  n?: number;
  image_urls?: string[];
  quality?: string;
  output_format?: string;
  frame_count?: number;
  frame_duration_ms?: number;
  skill?: "ecommerce" | "webpage";
  length?: "short" | "medium" | "long";
  image_with_roles?: Array<{ url: string; role: "style" | "subject" }>;
};
export type ApimartImagesProviderOptions = {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: FetchLike;
  requestTimeoutMs?: number;
  submitTimeoutMs?: number;
  webhookUrl?: ApimartWebhookUrl;
};
export class ApimartImagesAdapterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApimartImagesAdapterError";
  }
}
function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ApimartImagesAdapterError(`${field} must be a non-empty string`);
  }
  return value;
}
function optionalString(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined;
  return requiredString(value, field);
}
function optionalPositiveInteger(value: unknown, field: string): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isInteger(value) || (value as number) <= 0) {
    throw new ApimartImagesAdapterError(`${field} must be a positive integer`);
  }
  return value as number;
}
function normalizeBaseUrl(baseUrl: string): string {
  const normalized = baseUrl.replace(/\/+$/, "");
  if (!/^https?:\/\/[^/]+(?:\/.*)?$/i.test(normalized)) {
    throw new ApimartImagesAdapterError("APIMart base URL must be an HTTP(S) URL");
  }
  return normalized;
}
function getModelConfig(model: unknown): [ApimartImageModel, ApimartModelConfig] {
  const modelId = requiredString(model, "model") as ApimartImageModel;
  const config = APIMART_IMAGE_MODEL_CONFIGS[modelId];
  if (!config) throw new ApimartImagesAdapterError(`unsupported APIMart image model: ${modelId}`);
  return [modelId, config];
}
const ASPECT_RATIOS = new Set([
  "auto",
  "1:1",
  "3:2",
  "2:3",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "9:16",
  "16:9",
  "21:9",
  "1:4",
  "4:1",
  "1:8",
  "8:1",
]);
const IMAGE_SIZES = new Set(["0.5K", "1K", "2K", "3K", "4K"]);
const IMAGE_QUALITIES = new Set(["low", "medium", "high"]);
const ALLOWED_PAYLOAD_KEYS = new Set([
  "projectId",
  "prompt",
  "negativePrompt",
  "aspectRatio",
  "imageSize",
  "model",
  "numberOfImages",
  "referenceImages",
  "quality",
  "width",
  "height",
  "outputFormat",
  "frameCount",
  "frameDurationMs",
  "moodboardId",
  "longImage",
]);
function validateReferenceImage(value: string, index: number): string {
  return requireDirectImageUrl(value, `referenceImages[${index}]`);
}
function assertGptImage2Dimensions(
  model: ApimartImageModel,
  aspectRatio: string,
  width: number | undefined,
  height: number | undefined,
): void {
  if (width === undefined && height === undefined) return;
  if (!(APIMART_IMAGE_MODEL_CONFIGS[model] as ApimartModelConfig).useCustomDimensions) {
    throw new ApimartImagesAdapterError("custom dimensions are not supported by this model");
  }
  if (width === undefined || height === undefined) {
    throw new ApimartImagesAdapterError("gpt-image-2 width and height must be provided together");
  }
  if (aspectRatio === "auto") {
    throw new ApimartImagesAdapterError("gpt-image-2 auto size cannot include custom dimensions");
  }
  if (width % 16 !== 0 || height % 16 !== 0) {
    throw new ApimartImagesAdapterError("gpt-image-2 dimensions must be multiples of 16");
  }
  if (Math.max(width, height) > 3840) {
    throw new ApimartImagesAdapterError("gpt-image-2 dimensions exceed the maximum edge");
  }
  const pixels = width * height;
  if (pixels < 655_360 || pixels > 8_294_400) {
    throw new ApimartImagesAdapterError("gpt-image-2 dimensions exceed the pixel bounds");
  }
  if (Math.max(width, height) / Math.min(width, height) > 3) {
    throw new ApimartImagesAdapterError("gpt-image-2 dimensions exceed the maximum ratio");
  }
}
function readRequestPayload(task: WorkflowTaskRecord): {
  model: ApimartImageModel;
  body: ApimartImageGenerationBody;
} {
  if (!isRecord(task.requestPayload)) {
    throw new ApimartImagesAdapterError("APIMart image request payload must be an object");
  }
  const tagged = task.requestPayload;
  let payload = tagged;
  if ("operation" in tagged) {
    for (const key of Object.keys(tagged)) {
      if (
        key !== "operation" &&
        key !== "inputPreparation" &&
        key !== "metadata" &&
        key !== "payload"
      ) {
        throw new ApimartImagesAdapterError(`unsupported APIMart image payload field: ${key}`);
      }
    }
    if (tagged.inputPreparation !== undefined && tagged.inputPreparation !== "media-v1") {
      throw new ApimartImagesAdapterError("unsupported APIMart input preparation");
    }
    if (
      tagged.operation === "inpaint" &&
      task.providerModel === "gpt-image-2-official" &&
      isRecord(tagged.payload)
    ) {
      return {
        model: "gpt-image-2",
        body: buildApimartInpaintBody({
          prompt: tagged.payload.prompt as string,
          imageData: tagged.payload.imageData as string,
          maskData: tagged.payload.maskData as string,
        }),
      };
    }
    if (tagged.operation !== "generate" || !isRecord(tagged.payload)) {
      throw new ApimartImagesAdapterError("APIMart image adapter only accepts generate payloads");
    }
    if (tagged.metadata !== undefined && !isRecord(tagged.metadata)) {
      throw new ApimartImagesAdapterError("APIMart image metadata must be an object");
    }
    payload = tagged.payload;
  }
  for (const key of Object.keys(payload)) {
    if (!ALLOWED_PAYLOAD_KEYS.has(key)) {
      throw new ApimartImagesAdapterError(`unsupported APIMart image payload field: ${key}`);
    }
  }
  const [model, config] = getModelConfig(payload.model ?? task.providerModel);
  if (payload.model !== undefined && payload.model !== task.providerModel) {
    throw new ApimartImagesAdapterError("APIMart payload model does not match task providerModel");
  }
  const prompt = requiredString(payload.prompt, "prompt");
  const negativePrompt = optionalString(payload.negativePrompt, "negativePrompt");
  const aspectRatio =
    payload.aspectRatio === undefined ? "1:1" : requiredString(payload.aspectRatio, "aspectRatio");
  if (!ASPECT_RATIOS.has(aspectRatio)) {
    throw new ApimartImagesAdapterError(`unsupported APIMart aspect ratio: ${aspectRatio}`);
  }
  const imageSize =
    payload.imageSize === undefined ? "1K" : requiredString(payload.imageSize, "imageSize");
  if (!IMAGE_SIZES.has(imageSize)) {
    throw new ApimartImagesAdapterError(`unsupported APIMart image size: ${imageSize}`);
  }
  const numberOfImages = payload.numberOfImages === undefined ? 1 : payload.numberOfImages;
  if (
    typeof numberOfImages !== "number" ||
    !Number.isInteger(numberOfImages) ||
    numberOfImages < 1 ||
    numberOfImages > 4
  ) {
    throw new ApimartImagesAdapterError("numberOfImages must be an integer between 1 and 4");
  }
  const width = optionalPositiveInteger(payload.width, "width");
  const height = optionalPositiveInteger(payload.height, "height");
  const outputFormat = optionalString(payload.outputFormat, "outputFormat");
  if (outputFormat !== undefined && outputFormat !== "gif") {
    throw new ApimartImagesAdapterError(`unsupported APIMart output format: ${outputFormat}`);
  }
  const wantsGif = outputFormat === "gif";
  if (model !== KLING_V4_LONG_IMAGE_MODEL_ID && !wantsGif) {
    assertGptImage2Dimensions(model, aspectRatio, width, height);
  }
  const frameCount = optionalPositiveInteger(payload.frameCount, "frameCount");
  const frameDurationMs = optionalPositiveInteger(payload.frameDurationMs, "frameDurationMs");
  if (frameDurationMs !== undefined && !isValidGifFrameDuration(frameDurationMs)) {
    throw new ApimartImagesAdapterError(
      "frameDurationMs is outside the supported GIF duration range",
    );
  }

  const quality = optionalString(payload.quality, "quality");
  if (quality !== undefined && !IMAGE_QUALITIES.has(quality)) {
    throw new ApimartImagesAdapterError(`unsupported APIMart image quality: ${quality}`);
  }
  let imageUrls: string[] | undefined;
  if (payload.referenceImages !== undefined) {
    if (!Array.isArray(payload.referenceImages) || payload.referenceImages.length > 14) {
      throw new ApimartImagesAdapterError("referenceImages must contain at most 14 images");
    }
    imageUrls = payload.referenceImages.map((image, index) => {
      if (typeof image !== "string") {
        throw new ApimartImagesAdapterError(`referenceImages[${index}] must be a string`);
      }
      return validateReferenceImage(image, index);
    });
  }

  if (model === KLING_V4_LONG_IMAGE_MODEL_ID) {
    try {
      return {
        model,
        body: buildKlingLongImageProviderBody({
          prompt,
          negativePrompt,
          imageSize,
          numberOfImages,
          aspectRatio,
          referenceImages: imageUrls,
          longImage: isRecord(payload.longImage)
            ? {
                skill: payload.longImage.skill as "ecommerce" | "webpage",
                length: payload.longImage.length as "short" | "medium" | "long" | undefined,
                webpageRoles: Array.isArray(payload.longImage.webpageRoles)
                  ? payload.longImage.webpageRoles.filter(
                      (role): role is "style" | "subject" => role === "style" || role === "subject",
                    )
                  : undefined,
              }
            : undefined,
          width,
          height,
          quality,
          outputFormat,
        }),
      };
    } catch (error) {
      throw new ApimartImagesAdapterError(
        error instanceof Error ? error.message : "invalid Kling long image request",
      );
    }
  }

  const body: ApimartImageGenerationBody = {
    model: config.model,
    prompt: negativePrompt ? `${prompt}\n\nAvoid: ${negativePrompt}` : prompt,
    n: numberOfImages,
  };

  if (wantsGif) {
    if (!config.supportsGif) {
      throw new ApimartImagesAdapterError(`model ${model} does not support GIF output`);
    }
    if (imageUrls && imageUrls.length > 0) {
      throw new ApimartImagesAdapterError("GIF output is not supported for image edits");
    }
    if (numberOfImages !== 1) {
      throw new ApimartImagesAdapterError("GIF output supports one animation per request");
    }
    const gifWidth = width ?? 512;
    const gifHeight = height ?? 512;
    const dimensionError = validateGifFrameDimensions(gifWidth, gifHeight);
    if (dimensionError) {
      throw new ApimartImagesAdapterError(dimensionError);
    }
    const gifFrameCount = frameCount ?? GIF_DEFAULT_FRAME_COUNT;
    if (gifFrameCount < GIF_MIN_FRAME_COUNT || gifFrameCount > GIF_MAX_FRAME_COUNT) {
      throw new ApimartImagesAdapterError(
        `frameCount must be between ${GIF_MIN_FRAME_COUNT} and ${GIF_MAX_FRAME_COUNT}`,
      );
    }
    const budgetError = validateGifAnimationBudget({
      frameCount: gifFrameCount,
      height: gifHeight,
      width: gifWidth,
    });
    if (budgetError) {
      throw new ApimartImagesAdapterError(budgetError);
    }
    body.size = `${gifWidth}x${gifHeight}`;
    body.output_format = "gif";
    body.frame_count = gifFrameCount;
    if (frameDurationMs !== undefined) body.frame_duration_ms = frameDurationMs;
    if (config.supportsQuality && quality !== undefined) body.quality = quality;
    return { model, body };
  }

  if (!config.omitResolution) {
    const resolution = config.useCustomDimensions
      ? getGptImage2Resolution(width, height, imageSize)
      : imageSize;
    body.resolution = config.lowerCaseResolution ? resolution.toLowerCase() : resolution;
  }

  if (config.useCustomDimensions && width !== undefined && height !== undefined) {
    body.size = `${width}x${height}`;
  } else if (aspectRatio !== "auto" || config.sendAutoSize) {
    body.size = aspectRatio;
  }

  if (config.supportsQuality && quality !== undefined) body.quality = quality;
  if (imageUrls && imageUrls.length > 0) body.image_urls = imageUrls;
  return { model, body };
}
export function buildApimartImageSubmission(task: WorkflowTaskRecord) {
  const spec = readCompiledSubmission(task, "apimart-image");
  if (spec) return spec;
  const parsed = readRequestPayload(task);
  return { endpoint: APIMART_IMAGE_GENERATIONS_ENDPOINT, input: parsed.body };
}
function getGptImage2Resolution(
  width: number | undefined,
  height: number | undefined,
  imageSize: string,
): string {
  if (width !== undefined && height !== undefined) {
    const pixels = width * height;
    if (pixels <= 2_100_000) return "1k";
    if (pixels <= 5_300_000) return "2k";
    return "4k";
  }
  if (imageSize === "4K") return "4k";
  if (imageSize === "2K" || imageSize === "3K") return "2k";
  return "1k";
}
function providerOutputUrl(value: unknown, index: number): string {
  const url = requiredString(value, `result.images[${index}].url`).trim();
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("protocol");
  } catch {
    throw new ApimartImagesAdapterError(`result.images[${index}].url is not an HTTP(S) URL`);
  }
  return url;
}
function parseCompletedOutputs(task: RecordValue): ProviderStatusObservation {
  const result = isRecord(task.result) ? task.result : undefined;
  const images = result?.images;
  if (!Array.isArray(images) || images.length === 0) {
    return {
      kind: "failed",
      errorCode: "provider_result_invalid",
      errorMessage: "APIMart completed task did not contain image URLs",
    };
  }
  try {
    const outputs = images.flatMap((image, imageIndex) => {
      if (!isRecord(image)) throw new ApimartImagesAdapterError("image result must be an object");
      const urls = Array.isArray(image.url) ? image.url : [image.url];
      if (urls.length === 0) throw new ApimartImagesAdapterError("image result URL list is empty");
      return urls.map((url) => providerOutputUrl(url, imageIndex));
    });
    return {
      kind: "succeeded",
      outputs: outputs.map((sourceUrl, index) => ({ sourceUrl, mediaType: "image", index })),
    };
  } catch {
    return {
      kind: "failed",
      errorCode: "provider_result_invalid",
      errorMessage: "APIMart completed task contained an invalid image URL",
    };
  }
}
export function parseApimartImageTaskStatus(value: unknown): ProviderStatusObservation {
  if (!isRecord(value) || !isRecord(value.data)) {
    return {
      kind: "failed",
      errorCode: "provider_status_invalid",
      errorMessage: "APIMart task status response was invalid",
    };
  }

  const task = value.data;
  const status = typeof task.status === "string" ? task.status.trim().toLowerCase() : "";
  if (status === "completed") return parseCompletedOutputs(task);
  if (status === "failed") {
    const error = isRecord(task.error) ? task.error : undefined;
    const message =
      typeof error?.message === "string" && error.message.trim().length > 0
        ? error.message.slice(0, 500)
        : "APIMart task failed";
    return apimartTaskFailure(message);
  }
  if (status === "cancelled") {
    return {
      kind: "failed",
      errorCode: "provider_cancelled",
      errorMessage: "APIMart task was cancelled",
    };
  }
  if (["pending", "processing", "submitted", "queued", "in_progress"].includes(status)) {
    return { kind: "pending" };
  }
  return {
    kind: "failed",
    errorCode: "provider_status_unknown",
    errorMessage: status
      ? `APIMart task returned unknown status: ${status}`
      : "APIMart task status was missing",
  };
}
function apiCode(value: unknown): number | undefined {
  return isRecord(value) && typeof value.code === "number" ? value.code : undefined;
}
async function readJson(response: Response, operation: string): Promise<unknown> {
  const text = await readApimartText(response, operation);
  if (text.length > APIMART_MAX_RESPONSE_BYTES) {
    throw new ApimartImagesAdapterError(`APIMart ${operation} response body is too large`);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApimartImagesAdapterError(`APIMart ${operation} response was not valid JSON`);
  }
}
function assertSupportedTask(task: WorkflowTaskRecord, attempt: PreparedAttempt): void {
  if (readCompiledSubmission(task, "apimart-image", attempt)) return;
  if (
    task.provider !== "apimart" ||
    attempt.providerEndpoint !== APIMART_IMAGE_GENERATIONS_ENDPOINT
  ) {
    throw new ApimartImagesAdapterError("APIMart image adapter does not support this task");
  }
  readRequestPayload(task);
}
function requiredProviderRequestId(attempt: PreparedAttempt): string {
  return encodeURIComponent(requiredString(attempt.providerRequestId, "APIMart provider task id"));
}
export function createApimartImagesProviderAdapter(
  options: ApimartImagesProviderOptions,
): ProviderPort {
  const apiKey = requiredString(options.apiKey, "APIMart API key").trim();
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? APIMART_DEFAULT_BASE_URL);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const requestTimeoutMs = options.requestTimeoutMs ?? APIMART_DEFAULT_REQUEST_TIMEOUT_MS;
  const submitTimeoutMs = options.submitTimeoutMs ?? APIMART_SUBMIT_TIMEOUT_MS;
  if (!Number.isInteger(requestTimeoutMs) || requestTimeoutMs <= 0) {
    throw new ApimartImagesAdapterError("APIMart request timeout must be a positive integer");
  }
  async function request(
    operation: string,
    url: string,
    init: { method: "GET" | "POST"; body?: string },
  ): Promise<Response> {
    return requestApimart(
      fetchImpl,
      url,
      {
        method: init.method,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${apiKey}`,
          ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(init.body === undefined ? {} : { body: init.body }),
      },
      operation,
      init.method === "POST" ? submitTimeoutMs : requestTimeoutMs,
    );
  }
  return {
    supportsIdempotencyKey: false,
    async submit({ task, attempt }) {
      assertSupportedTask(task, attempt);
      const body = await withApimartWebhook(
        buildApimartImageSubmission(task).input,
        { task, attempt },
        options.webhookUrl,
      );
      const response = await request(
        "image submission",
        `${baseUrl}/${APIMART_IMAGE_GENERATIONS_ENDPOINT}`,
        {
          method: "POST",
          body: JSON.stringify(body),
        },
      );
      if (!response.ok) return apimartSubmissionFailure(response.status);

      const json = await readJson(response, "image submission");
      const code = apiCode(json);
      if (code !== undefined && (code < 200 || code >= 300)) {
        return apimartSubmissionFailure(code, "API");
      }
      if (!isRecord(json) || !Array.isArray(json.data) || !isRecord(json.data[0])) {
        throw new ApimartImagesAdapterError(
          "APIMart submission response did not include task data",
        );
      }
      const taskId = requiredString(json.data[0].task_id, "APIMart task_id");
      return { kind: "accepted", providerRequestId: taskId };
    },

    async lookup({ task, attempt }) {
      assertSupportedTask(task, attempt);
      return { kind: "unsupported" };
    },

    async status({ task, attempt }) {
      assertSupportedTask(task, attempt);
      const taskId = requiredProviderRequestId(attempt);
      const response = await request("task status", `${baseUrl}/v1/tasks/${taskId}?language=zh`, {
        method: "GET",
      });
      if (!response.ok) {
        throw new ApimartImagesAdapterError(
          `APIMart task status request failed with HTTP ${response.status}`,
        );
      }
      return parseApimartImageTaskStatus(await readJson(response, "task status"));
    },

    async cancel({ task, attempt }) {
      assertSupportedTask(task, attempt);
      return "not_supported";
    },
  };
}
