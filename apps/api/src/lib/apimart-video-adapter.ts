import { APIMART_REQUEST_TIMEOUT_MS, APIMART_VIDEO_GENERATION_TIMEOUT_MS } from "@repo/shared";
import {
  ApimartApiError,
  ApimartTimeoutError,
  type ProviderFetch,
  type ProviderFetchInit,
  defaultProviderFetch,
  fetchWithTimeout,
  readTimedResponseBody,
  readTimedResponseJson,
} from "./apimart-provider-http";
import type { EditVideoParams, GenerateVideoParams, GenerateVideoResult } from "./gemini-ai";
import { parseRetryAfterMs, withProviderRateLimitRetry } from "./provider-retry";

const APIMART_DEFAULT_BASE_URL = "https://api.apimart.ai";
const DEFAULT_POLL_INTERVAL_MS = 2_000;
const DEFAULT_TIMEOUT_MS = APIMART_VIDEO_GENERATION_TIMEOUT_MS;
const DEFAULT_REQUEST_TIMEOUT_MS = APIMART_REQUEST_TIMEOUT_MS;

interface ApimartVideoModelConfig {
  model: string;
  aspectRatioField: "aspect_ratio" | "size";
  autoAspectRatioValue?: string;
  audioField?: "audio" | "generate_audio";
  defaultResolution?: "480p" | "720p" | "1080p";
  upperCaseResolution?: boolean;
  mode?: "pro";
  useImageWithRoles?: boolean;
  useFirstLastFields?: boolean;
  firstFrameField?: "first_frame_image";
}

const APIMART_VIDEO_MODEL_CONFIGS: Record<string, ApimartVideoModelConfig> = {
  "veo-3.1-fast-generate-preview": {
    model: "veo3.1-fast-official",
    aspectRatioField: "aspect_ratio",
    defaultResolution: "720p",
    useFirstLastFields: true,
  },
  "veo-3.1-generate-preview": {
    model: "veo3.1-quality-official",
    aspectRatioField: "aspect_ratio",
    defaultResolution: "720p",
    useFirstLastFields: true,
  },
  "kling-v3-pro": {
    model: "kling-v3",
    aspectRatioField: "aspect_ratio",
    mode: "pro",
  },
  "seedance-v1.5-pro": {
    model: "doubao-seedance-1-5-pro",
    aspectRatioField: "aspect_ratio",
    audioField: "audio",
    defaultResolution: "720p",
    useImageWithRoles: true,
  },
  "seedance-2.0": {
    model: "doubao-seedance-2.0",
    aspectRatioField: "size",
    autoAspectRatioValue: "adaptive",
    audioField: "generate_audio",
    defaultResolution: "720p",
    useImageWithRoles: true,
  },
  "seedance-2.0-fast": {
    model: "doubao-seedance-2.0-fast",
    aspectRatioField: "size",
    autoAspectRatioValue: "adaptive",
    audioField: "generate_audio",
    defaultResolution: "720p",
    useImageWithRoles: true,
  },
  "happy-horse": {
    model: "happyhorse-1.0",
    aspectRatioField: "size",
    defaultResolution: "1080p",
    upperCaseResolution: true,
    firstFrameField: "first_frame_image",
  },
};

export interface ApimartVideoGenerationBody {
  model: string;
  prompt: string;
  duration?: number;
  aspect_ratio?: string;
  size?: string;
  resolution?: string;
  mode?: string;
  audio?: boolean;
  generate_audio?: boolean;
  image_urls?: string[];
  image_with_roles?: Array<{ url: string; role: "first_frame" | "last_frame" }>;
  first_frame_image?: string;
  last_frame_image?: string;
}

export interface ApimartVideoEditBody {
  model: string;
  prompt: string;
  video_url: string;
  resolution?: string;
  image_urls?: string[];
}

interface ApimartSubmitResponse {
  data?: Array<{ task_id?: string }>;
}

interface ApimartTaskResponse {
  data?: {
    id?: string;
    status?: string;
    result?: {
      videos?: Array<{ url?: string | string[]; expires_at?: number }>;
    };
    error?: {
      code?: number;
      message?: string;
      type?: string;
    };
  };
}

export interface ApimartVideoGenerationAdapterOptions {
  apiKey: string;
  baseUrl?: string;
  fetch?: ProviderFetch;
  pollIntervalMs?: number;
  timeoutMs?: number;
  requestTimeoutMs?: number;
}

type ResolvedVideoMedia = {
  referenceImageUrls?: string[];
  startImageUrl?: string;
  endImageUrl?: string;
};
type ResolvedVideoEditMedia = { videoUrl: string; referenceImageUrls?: string[] };

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getApimartVideoModelConfig(modelId: string | undefined): ApimartVideoModelConfig {
  const internalModel = modelId || "veo-3.1-fast-generate-preview";
  const config = APIMART_VIDEO_MODEL_CONFIGS[internalModel];
  if (!config) {
    throw new Error(`Model ${internalModel} is not supported by APIMart video adapter`);
  }
  return config;
}

export function canApimartExecuteVideoModel(modelId: string): boolean {
  return modelId in APIMART_VIDEO_MODEL_CONFIGS;
}

export function buildApimartVideoGenerationBody(
  params: GenerateVideoParams,
  media: ResolvedVideoMedia = {},
): ApimartVideoGenerationBody {
  const config = getApimartVideoModelConfig(params.model);
  const body: ApimartVideoGenerationBody = {
    model: config.model,
    prompt: params.prompt,
    duration: params.duration ?? 5,
  };

  const aspectRatio = params.aspectRatio || "16:9";
  body[config.aspectRatioField] =
    aspectRatio === "auto" && config.autoAspectRatioValue
      ? config.autoAspectRatioValue
      : aspectRatio;

  const resolution = getVideoResolution(params.resolution, config);
  if (resolution) body.resolution = resolution;
  if (config.mode) body.mode = config.mode;
  if (config.audioField) body[config.audioField] = true;

  applyVideoMedia(body, config, media);
  return body;
}

export function buildApimartVideoEditBody(
  params: EditVideoParams,
  media: ResolvedVideoEditMedia,
): ApimartVideoEditBody {
  const config = getApimartVideoModelConfig(params.model);
  const body: ApimartVideoEditBody = {
    model: config.model,
    prompt: params.prompt,
    video_url: media.videoUrl,
    resolution: getVideoResolution(params.resolution, config),
  };
  if (media.referenceImageUrls?.length) {
    body.image_urls = media.referenceImageUrls;
  }
  return body;
}

function applyVideoMedia(
  body: ApimartVideoGenerationBody,
  config: ApimartVideoModelConfig,
  media: ResolvedVideoMedia,
) {
  if (media.startImageUrl) {
    if (config.useFirstLastFields) {
      body.first_frame_image = media.startImageUrl;
      if (media.endImageUrl) body.last_frame_image = media.endImageUrl;
      return;
    }
    if (config.useImageWithRoles && media.endImageUrl) {
      body.image_with_roles = [
        { url: media.startImageUrl, role: "first_frame" },
        { url: media.endImageUrl, role: "last_frame" },
      ];
      return;
    }
    if (config.firstFrameField) {
      body[config.firstFrameField] = media.startImageUrl;
      return;
    }
    body.image_urls = media.endImageUrl
      ? [media.startImageUrl, media.endImageUrl]
      : [media.startImageUrl];
    return;
  }

  if (media.referenceImageUrls?.length) {
    body.image_urls = media.referenceImageUrls;
  }
}

function getVideoResolution(
  resolution: GenerateVideoParams["resolution"] | undefined,
  config: ApimartVideoModelConfig,
): string | undefined {
  const value = resolution ?? config.defaultResolution;
  if (!value) return undefined;
  return config.upperCaseResolution ? value.toUpperCase() : value;
}

function stripBase64Prefix(value: string): { mimeType: string; payload: string } {
  const match = value.match(/^data:([^;]+);base64,(.+)$/);
  if (match) return { mimeType: match[1], payload: match[2] };
  return { mimeType: "image/png", payload: value };
}

function getImageExtension(mimeType: string): string {
  return mimeType.split("/")[1]?.replace("jpeg", "jpg") || "png";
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
    throw new ApimartApiError("APIMart video response did not include a task_id");
  }
  return taskId;
}

function extractCompletedVideoUrl(task: ApimartTaskResponse["data"]): string | undefined {
  const videos = task?.result?.videos;
  if (!Array.isArray(videos)) return undefined;
  for (const video of videos) {
    if (Array.isArray(video.url)) {
      const url = video.url.find(
        (item): item is string => typeof item === "string" && item.length > 0,
      );
      if (url) return url;
    }
    if (typeof video.url === "string" && video.url.length > 0) return video.url;
  }
  return undefined;
}

export class ApimartVideoGenerationAdapter {
  private readonly baseUrl: string;
  private readonly fetch: ProviderFetch;
  private readonly pollIntervalMs: number;
  private readonly timeoutMs: number;
  private readonly requestTimeoutMs: number;
  constructor(private readonly options: ApimartVideoGenerationAdapterOptions) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl || APIMART_DEFAULT_BASE_URL);
    this.fetch = options.fetch || defaultProviderFetch;
    this.pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  }
  async generateVideo(params: GenerateVideoParams): Promise<GenerateVideoResult> {
    const startTime = Date.now();
    const deadlineMs = startTime + this.timeoutMs;
    const media = await this.resolveGenerationMedia(params, deadlineMs);
    const requestBody = buildApimartVideoGenerationBody(params, media);
    const taskId = await this.submitGeneration(requestBody, deadlineMs);
    params.onProviderRequestId?.(taskId);
    return this.downloadCompletedVideo(taskId, startTime, deadlineMs);
  }
  async editVideo(params: EditVideoParams): Promise<GenerateVideoResult> {
    const startTime = Date.now();
    const deadlineMs = startTime + this.timeoutMs;
    const media = await this.resolveEditMedia(params, deadlineMs);
    const requestBody = buildApimartVideoEditBody(params, media);
    const taskId = await this.submitGeneration(requestBody, deadlineMs);
    params.onProviderRequestId?.(taskId);
    return this.downloadCompletedVideo(taskId, startTime, deadlineMs);
  }
  private async resolveGenerationMedia(
    params: GenerateVideoParams,
    deadlineMs: number,
  ): Promise<ResolvedVideoMedia> {
    const referenceImages =
      params.referenceImages ?? (params.referenceImage ? [params.referenceImage] : []);
    const [referenceImageUrls, startImageUrl, endImageUrl] = await Promise.all([
      Promise.all(referenceImages.map((image) => this.resolveImageUrl(image, deadlineMs))),
      params.startImage
        ? this.resolveImageUrl(params.startImage, deadlineMs)
        : Promise.resolve(undefined),
      params.endImage
        ? this.resolveImageUrl(params.endImage, deadlineMs)
        : Promise.resolve(undefined),
    ]);
    return { referenceImageUrls, startImageUrl, endImageUrl };
  }
  private async resolveEditMedia(
    params: EditVideoParams,
    deadlineMs: number,
  ): Promise<ResolvedVideoEditMedia> {
    const referenceImageUrls = await Promise.all(
      (params.referenceImages ?? []).map((image) => this.resolveImageUrl(image, deadlineMs)),
    );
    return { videoUrl: params.videoUrl, referenceImageUrls };
  }
  private async resolveImageUrl(image: string, deadlineMs: number): Promise<string> {
    if (
      image.startsWith("http://") ||
      image.startsWith("https://") ||
      image.startsWith("asset://")
    ) {
      return image;
    }

    const { mimeType, payload } = stripBase64Prefix(image);
    const buffer = Buffer.from(payload.replace(/\s/g, ""), "base64");
    const file = new File([new Uint8Array(buffer)], `image.${getImageExtension(mimeType)}`, {
      type: mimeType,
    });
    const formData = new FormData();
    formData.append("file", file);
    const json = await this.requestJson(
      `${this.baseUrl}/v1/uploads/images`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${this.options.apiKey}` },
        body: formData,
      },
      deadlineMs,
    );
    const url = isRecord(json) && typeof json.url === "string" ? json.url : undefined;
    if (!url) throw new ApimartApiError("APIMart image upload response did not include a URL");
    return url;
  }

  private async submitGeneration(
    body: ApimartVideoGenerationBody | ApimartVideoEditBody,
    deadlineMs: number,
  ): Promise<string> {
    const json = await this.requestJson(
      `${this.baseUrl}/v1/videos/generations`,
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

  private async downloadCompletedVideo(
    taskId: string,
    startTime: number,
    deadlineMs: number,
  ): Promise<GenerateVideoResult> {
    const task = await this.pollTask(taskId, deadlineMs);
    const videoUrl = extractCompletedVideoUrl(task);
    if (!videoUrl) {
      throw new ApimartApiError(`APIMart task ${taskId} completed without video URLs`);
    }

    const timed = await fetchWithTimeout(
      this.fetch,
      videoUrl,
      {
        method: "GET",
        headers: {
          "User-Agent": "Berryon/1.0 (+apimart-download)",
          Accept: "video/*,*/*",
        },
      },
      {
        requestTimeoutMs: this.requestTimeoutMs,
        deadlineMs,
        label: "APIMart video download",
      },
    );
    const response = timed.response;
    if (!response.ok) {
      timed.abort();
      throw new ApimartApiError(`Failed to download APIMart video: ${response.status}`);
    }

    const buffer = await readTimedResponseBody(timed, {
      requestTimeoutMs: this.requestTimeoutMs,
      deadlineMs,
      label: "APIMart video download",
    });

    return {
      videoData: Buffer.from(buffer),
      mimeType: response.headers.get("content-type") || "video/mp4",
      durationMs: Date.now() - startTime,
      providerRequestId: taskId,
    };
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
        throw new ApimartApiError(message, undefined, task.error?.code, task.error?.type);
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
      { label: `APIMart ${init.method ?? "GET"} ${new URL(url).pathname}` },
    );
  }
}
