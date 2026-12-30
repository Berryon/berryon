import {
  APIMART_REQUEST_TIMEOUT_MS,
  APIMART_VIDEO_GENERATION_TIMEOUT_MS,
  HAPPYWAN_DELIVERY_MS,
  isCatalogVideoModelId,
  isHappyWanModel,
  MAGI_2_DELIVERY_MS,
  MAGI_2_MODEL_ID,
  MUSE_VIDEO_2_DELIVERY_MS,
  MUSE_VIDEO_2_MODEL_ID,
  privateAvatarAssetReferenceSchema,
} from "@repo/shared";
import { type MediaKind, resolveApimartMediaUrl } from "./apimart-media-upload";
import {
  ApimartApiError,
  ApimartTimeoutError,
  defaultProviderFetch,
  fetchWithTimeout,
  type ProviderFetch,
  type ProviderFetchInit,
  readTimedResponseBody,
  readTimedResponseJson,
} from "./apimart-provider-http";
import {
  type ApimartVideoEditBody,
  type ApimartVideoGenerationBody,
  buildApimartVideoEditBody,
  buildApimartVideoGenerationBody,
  type ResolvedVideoEditMedia,
  type ResolvedVideoMedia,
} from "./apimart-video-request";
import type { EditVideoParams, GenerateVideoParams, GenerateVideoResult } from "./generation-types";
import { parseRetryAfterMs, withProviderRateLimitRetry } from "./provider-retry";

const VIDEO_DOWNLOAD_TIMEOUT_MS = 120_000;
const APIMART_DEFAULT_BASE_URL = "https://api.apimart.ai";
const DEFAULT_POLL_INTERVAL_MS = 2_000;
const DEFAULT_TIMEOUT_MS = APIMART_VIDEO_GENERATION_TIMEOUT_MS;
const DEFAULT_REQUEST_TIMEOUT_MS = APIMART_REQUEST_TIMEOUT_MS;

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

export {
  buildApimartVideoEditBody,
  buildApimartVideoGenerationBody,
  canApimartExecuteVideoModel,
} from "./apimart-video-request";

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
    const budgetMs =
      params.model === MAGI_2_MODEL_ID
        ? MAGI_2_DELIVERY_MS
        : isHappyWanModel(params.model)
          ? HAPPYWAN_DELIVERY_MS
          : params.model === MUSE_VIDEO_2_MODEL_ID
            ? MUSE_VIDEO_2_DELIVERY_MS
            : this.timeoutMs;
    const deadlineMs = startTime + budgetMs;
    const requestBody = isCatalogVideoModelId(params.model ?? "")
      ? buildApimartVideoGenerationBody(params)
      : buildApimartVideoGenerationBody(
          params,
          await this.resolveGenerationMedia(params, deadlineMs),
        );
    const taskId = await this.submitGeneration(requestBody, deadlineMs);
    await params.onProviderRequestId?.(taskId);
    return this.downloadCompletedVideo(taskId, startTime, deadlineMs);
  }
  async editVideo(params: EditVideoParams): Promise<GenerateVideoResult> {
    const startTime = Date.now();
    const deadlineMs = startTime + this.timeoutMs;
    const media = await this.resolveEditMedia(params, deadlineMs);
    const requestBody = buildApimartVideoEditBody(params, media);
    const taskId = await this.submitGeneration(requestBody, deadlineMs);
    await params.onProviderRequestId?.(taskId);
    return this.downloadCompletedVideo(taskId, startTime, deadlineMs);
  }
  private async resolveGenerationMedia(
    params: GenerateVideoParams,
    deadlineMs: number,
  ): Promise<ResolvedVideoMedia> {
    const referenceImages =
      params.referenceImages ?? (params.referenceImage ? [params.referenceImage] : []);
    // Stage sequentially to bound memory when a request includes multiple large clips.
    const resolve = (kind: MediaKind, value: string) =>
      this.resolveMediaUrl(value, kind, deadlineMs);
    const referenceImageUrls: string[] = [];
    const referenceVideoUrls: string[] = [];
    const referenceAudioUrls: string[] = [];
    for (const image of referenceImages) referenceImageUrls.push(await resolve("image", image));
    for (const video of params.referenceVideos ?? [])
      referenceVideoUrls.push(await resolve("video", video));
    for (const audio of params.referenceAudios ?? [])
      referenceAudioUrls.push(await resolve("audio", audio));
    return {
      referenceImageUrls,
      referenceVideoUrls,
      referenceAudioUrls,
      referenceAssets: params.referenceAssets?.map((asset) =>
        privateAvatarAssetReferenceSchema.parse(asset),
      ),
      startImageUrl: params.startImage ? await resolve("image", params.startImage) : undefined,
      endImageUrl: params.endImage ? await resolve("image", params.endImage) : undefined,
    };
  }
  private async resolveEditMedia(
    params: EditVideoParams,
    deadlineMs: number,
  ): Promise<ResolvedVideoEditMedia> {
    const [videoUrl, referenceImageUrls] = await Promise.all([
      this.resolveMediaUrl(params.videoUrl, "video", deadlineMs),
      Promise.all(
        (params.referenceImages ?? []).map((image) =>
          this.resolveMediaUrl(image, "image", deadlineMs),
        ),
      ),
    ]);
    return { videoUrl, referenceImageUrls };
  }

  // Use the task's APIMart account for private objects. Video models need direct URLs.
  private async resolveMediaUrl(
    value: string,
    kind: MediaKind,
    deadlineMs: number,
  ): Promise<string> {
    return resolveApimartMediaUrl(value, kind, {
      baseUrl: this.baseUrl,
      apiKey: this.options.apiKey,
      requestJson: (url, init) => this.requestJson(url, init, deadlineMs),
    });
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

  async downloadCompletedVideo(
    taskId: string,
    startTime: number,
    deadlineMs: number,
  ): Promise<GenerateVideoResult> {
    const task = await this.pollTask(taskId, deadlineMs);
    const videoUrl = extractCompletedVideoUrl(task);
    if (!videoUrl) {
      throw new ApimartApiError(`APIMart task ${taskId} completed without video URLs`);
    }

    const requestTimeoutMs = Math.max(this.requestTimeoutMs, VIDEO_DOWNLOAD_TIMEOUT_MS);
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
        requestTimeoutMs,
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
      requestTimeoutMs,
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
