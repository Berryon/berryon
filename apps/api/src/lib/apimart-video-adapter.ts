import {
  APIMART_REQUEST_TIMEOUT_MS,
  APIMART_VIDEO_GENERATION_TIMEOUT_MS,
  HAPPYWAN_DELIVERY_MS,
  isHappyWanModel,
  MAGI_2_DELIVERY_MS,
  MAGI_2_MODEL_ID,
  MAX_BUFFERED_VIDEO_REFERENCE_SIZE,
  MAX_UPLOAD_SIZE,
  mediaKeyFromUrl,
  mediaReferenceSchema,
  privateAvatarAssetReferenceSchema,
} from "@repo/shared";
import { FormData } from "undici";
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
import { prepareImage } from "./image-processing";
import { parseRetryAfterMs, withProviderRateLimitRetry } from "./provider-retry";
import { readR2Bytes } from "./r2";
import { isSelfHostLocalMediaUrl } from "./resolve-upstream-media-url";

const APIMART_DEFAULT_BASE_URL = "https://api.apimart.ai";
const APIMART_AUDIO_UPLOAD_LIMIT = 15 * 1024 * 1024;
const clipMimeTypes = {
  video: new Map([
    ["mp4", "video/mp4"],
    ["webm", "video/webm"],
    ["mov", "video/quicktime"],
  ]),
  audio: new Map([
    ["mp3", "audio/mpeg"],
    ["wav", "audio/wav"],
    ["m4a", "audio/mp4"],
  ]),
};
type MediaKind = "image" | "video" | "audio";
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
          : this.timeoutMs;
    const deadlineMs = startTime + budgetMs;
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
    const url = mediaReferenceSchema.parse(value);
    if (!isSelfHostLocalMediaUrl(url)) return url;
    const key = mediaKeyFromUrl(url);
    if (!key) throw new ApimartApiError(`Invalid local ${kind} resource`);
    let file: File;
    if (kind === "image") {
      const image = await prepareImage(await readR2Bytes(key, MAX_UPLOAD_SIZE), {
        format: "jpeg-or-png",
      });
      file = new File([new Uint8Array(image.data)], `source.${image.mimeType.split("/")[1]}`, {
        type: image.mimeType,
      });
    } else {
      const extension = key.toLowerCase().split(".").pop() ?? "";
      const type = clipMimeTypes[kind].get(extension);
      if (!type)
        throw new ApimartApiError(
          `Unsupported APIMart ${kind} upload format. Use ${[...clipMimeTypes[kind].keys()].join(", ")}`,
        );
      const bytes = await readR2Bytes(
        key,
        kind === "video" ? MAX_BUFFERED_VIDEO_REFERENCE_SIZE : APIMART_AUDIO_UPLOAD_LIMIT,
      );
      file = new File([new Uint8Array(bytes)], `source.${extension}`, { type });
    }
    const form = new FormData();
    form.append("file", file);
    const uploaded = await this.requestJson(
      `${this.baseUrl}/v1/uploads/${kind}s?retention_days=3`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${this.options.apiKey}` },
        body: form,
      },
      deadlineMs,
    );
    const staged = mediaReferenceSchema.safeParse(isRecord(uploaded) ? uploaded.url : undefined);
    if (!staged.success || isSelfHostLocalMediaUrl(staged.data))
      throw new ApimartApiError(`APIMart ${kind} upload did not return a public URL`);
    return staged.data;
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
      { label: `APIMart ${init.method ?? "GET"} ${new URL(url).pathname}` },
    );
  }
}
