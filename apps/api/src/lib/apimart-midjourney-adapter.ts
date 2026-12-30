import { normalizeApimartMidjourneyPrompt } from "@repo/generation-core";
import {
  APIMART_IMAGE_GENERATION_TIMEOUT_MS,
  APIMART_REQUEST_TIMEOUT_MS,
  mediaReferenceSchema,
} from "@repo/shared";
import sharp from "sharp";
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
import type {
  GenerateImageParams,
  GenerateImageResult,
  GenerateMultipleImagesResult,
} from "./generation-types";
import { parseRetryAfterMs, withProviderRateLimitRetry } from "./provider-retry";
import { resolveUpstreamReferenceUrl } from "./resolve-upstream-media-url";

const APIMART_DEFAULT_BASE_URL = "https://api.apimart.ai";
const DEFAULT_POLL_INTERVAL_MS = 2_000;
const DEFAULT_TIMEOUT_MS = APIMART_IMAGE_GENERATION_TIMEOUT_MS;
const DEFAULT_REQUEST_TIMEOUT_MS = APIMART_REQUEST_TIMEOUT_MS;
const MIDJOURNEY_OUTPUT_COUNT = 4;

const MIDJOURNEY_VERSIONS = {
  "midjourney-v8.2": "8.2",
  "midjourney-v8.1": "8.1",
  "midjourney-v7": "7",
} as const;

type MidjourneyModel = keyof typeof MIDJOURNEY_VERSIONS;

export interface ApimartMidjourneyBody {
  prompt: string;
  negative_prompt?: string;
  size: string;
  version: (typeof MIDJOURNEY_VERSIONS)[MidjourneyModel];
  speed: "fast";
  image_urls?: string[];
  iw?: number;
  hd?: true;
  raw?: true;
}

interface ApimartSubmitResponse {
  data?: Array<{ task_id?: string }>;
}

interface ApimartTaskData {
  id?: string;
  status?: string;
  result?: { images?: Array<{ url?: string | string[] }> };
  error?: { code?: number; message?: string; type?: string };
}

interface ApimartTaskResponse {
  data?: ApimartTaskData;
}

export interface ApimartMidjourneyAdapterOptions {
  apiKey: string;
  baseUrl?: string;
  fetch?: ProviderFetch;
  pollIntervalMs?: number;
  timeoutMs?: number;
  requestTimeoutMs?: number;
}

function normalizeReference(image: string): string {
  return mediaReferenceSchema.parse(image);
}

function getVersion(model: string | undefined): ApimartMidjourneyBody["version"] {
  const version = model ? MIDJOURNEY_VERSIONS[model as MidjourneyModel] : undefined;
  if (!version) {
    throw new Error(`Model ${model ?? "unknown"} is not supported by APIMart Midjourney adapter`);
  }
  return version;
}

export function canApimartMidjourneyExecuteModel(modelId: string): modelId is MidjourneyModel {
  return modelId in MIDJOURNEY_VERSIONS;
}

export function buildApimartMidjourneyBody(params: GenerateImageParams): ApimartMidjourneyBody {
  const version = getVersion(params.model);
  const references = params.referenceImages?.filter(Boolean);
  const normalized = normalizeApimartMidjourneyPrompt({
    prompt: params.prompt,
    version,
    negativePrompt: params.negativePrompt,
    hasReferenceImages: Boolean(references?.length),
  });
  const body: ApimartMidjourneyBody = {
    prompt: normalized.prompt,
    size: params.aspectRatio && params.aspectRatio !== "auto" ? params.aspectRatio : "1:1",
    version,
    speed: "fast",
  };
  if (normalized.negativePrompt) {
    body.negative_prompt = normalized.negativePrompt;
  }
  if (references?.length) {
    body.image_urls = references.map(normalizeReference);
    body.iw = params.midjourneyOptions?.referenceStrength ?? 1;
  }
  if (version !== "7" && params.imageSize === "2K" && params.midjourneyOptions?.hd) {
    body.hd = true;
  }
  if (params.midjourneyOptions?.raw || normalized.rawFromPrompt) {
    body.raw = true;
  }
  return body;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getApiError(json: unknown): { code?: number; message: string; type?: string } | null {
  if (typeof json !== "object" || json === null || !("error" in json)) return null;
  const error = json.error;
  if (typeof error !== "object" || error === null) return null;
  const record = error as Record<string, unknown>;
  return {
    code: typeof record.code === "number" ? record.code : undefined,
    message: typeof record.message === "string" ? record.message : "APIMart request failed",
    type: typeof record.type === "string" ? record.type : undefined,
  };
}

function extractImageUrls(task: ApimartTaskData): string[] {
  return (task.result?.images ?? []).flatMap((image) => {
    if (Array.isArray(image.url)) {
      return image.url.filter((url): url is string => typeof url === "string" && url.length > 0);
    }
    return typeof image.url === "string" && image.url.length > 0 ? [image.url] : [];
  });
}

export class ApimartMidjourneyAdapter {
  private readonly baseUrl: string;
  private readonly fetch: ProviderFetch;
  private readonly pollIntervalMs: number;
  private readonly timeoutMs: number;
  private readonly requestTimeoutMs: number;

  constructor(private readonly options: ApimartMidjourneyAdapterOptions) {
    this.baseUrl = (options.baseUrl ?? APIMART_DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.fetch = options.fetch ?? defaultProviderFetch;
    this.pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  }

  async generateImages(params: GenerateImageParams): Promise<GenerateMultipleImagesResult> {
    const startTime = Date.now();
    const deadlineMs = startTime + this.timeoutMs;
    const body = buildApimartMidjourneyBody(params);
    if (body.image_urls)
      body.image_urls = await Promise.all(body.image_urls.map(resolveUpstreamReferenceUrl));
    const taskId = await this.submit(body, deadlineMs);
    await params.onProviderRequestId?.(taskId);
    return this.downloadImages(taskId, startTime, deadlineMs);
  }

  async downloadImages(taskId: string, startTime: number, deadlineMs: number) {
    const task = await this.poll(taskId, deadlineMs);
    const imageUrls = extractImageUrls(task);
    if (imageUrls.length !== MIDJOURNEY_OUTPUT_COUNT) {
      throw new ApimartApiError(
        `APIMart Midjourney task ${taskId} expected 4 image URLs, received ${imageUrls.length}`,
      );
    }
    const images = await Promise.all(
      imageUrls.map((url, index) => this.downloadImage(url, index, startTime, deadlineMs)),
    );
    return { images, totalDurationMs: Date.now() - startTime, providerRequestId: taskId };
  }

  private async submit(body: ApimartMidjourneyBody, deadlineMs: number): Promise<string> {
    const json = (await this.requestJson(
      `${this.baseUrl}/v1/midjourney/generations`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.options.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
      deadlineMs,
    )) as ApimartSubmitResponse;
    const taskId = json.data?.[0]?.task_id;
    if (!taskId) throw new ApimartApiError("APIMart generation response did not include a task_id");
    return taskId;
  }

  private async poll(taskId: string, deadlineMs: number): Promise<ApimartTaskData> {
    const url = `${this.baseUrl}/v1/tasks/${encodeURIComponent(taskId)}?language=zh`;
    while (Date.now() <= deadlineMs) {
      const json = (await this.requestJson(
        url,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${this.options.apiKey}` },
        },
        deadlineMs,
      )) as ApimartTaskResponse;
      const task = json.data;
      if (!task) throw new ApimartApiError(`APIMart status response omitted task data: ${taskId}`);
      if (task.status === "completed") return task;
      if (task.status === "failed") {
        throw new ApimartApiError(
          task.error?.message ?? `APIMart task ${taskId} failed`,
          undefined,
          task.error?.code,
          task.error?.type,
          undefined,
          task.error,
        );
      }
      if (task.status === "cancelled") {
        throw new ApimartApiError(`APIMart task ${taskId} was cancelled`);
      }
      if (task.status && !["pending", "processing", "submitted"].includes(task.status)) {
        throw new ApimartApiError(`APIMart task ${taskId} returned unknown status: ${task.status}`);
      }
      await sleep(Math.min(this.pollIntervalMs, Math.max(0, deadlineMs - Date.now())));
    }
    throw new ApimartTimeoutError(`APIMart task ${taskId} timed out after ${this.timeoutMs}ms`);
  }

  private async downloadImage(
    url: string,
    index: number,
    startTime: number,
    deadlineMs: number,
  ): Promise<GenerateImageResult> {
    const timed = await fetchWithTimeout(
      this.fetch,
      url,
      {
        method: "GET",
        headers: { "User-Agent": "Berryon/1.0 (+apimart-download)", Accept: "image/*,*/*" },
      },
      {
        requestTimeoutMs: this.requestTimeoutMs,
        deadlineMs,
        label: `APIMart Midjourney image download ${index}`,
      },
    );
    const response = timed.response;
    if (!response.ok) {
      timed.abort();
      throw new ApimartApiError(`Failed to download APIMart image ${index}: ${response.status}`);
    }
    const imageData = Buffer.from(
      await readTimedResponseBody(timed, {
        requestTimeoutMs: this.requestTimeoutMs,
        deadlineMs,
        label: `APIMart Midjourney image download ${index}`,
      }),
    );
    const metadata = await sharp(imageData).metadata();
    if (!metadata.width || !metadata.height) {
      throw new ApimartApiError(`APIMart image ${index} did not contain readable dimensions`);
    }
    return {
      imageData,
      width: metadata.width,
      height: metadata.height,
      mimeType: response.headers.get("content-type") || "image/png",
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
          label: `APIMart Midjourney ${init.method ?? "GET"} ${new URL(url).pathname}`,
        });
        const response = timed.response;
        const json = await readTimedResponseJson(timed, {
          requestTimeoutMs: this.requestTimeoutMs,
          deadlineMs,
          label: `APIMart Midjourney ${init.method ?? "GET"} ${new URL(url).pathname}`,
        });
        const apiError = getApiError(json);
        if (!response.ok || apiError) {
          const message =
            apiError?.message ?? `APIMart request failed with HTTP ${response.status}`;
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
        label: `APIMart Midjourney ${init.method ?? "GET"} ${new URL(url).pathname}`,
        deadlineMs,
        retryStatusRead: init.method === "GET",
      },
    );
  }
}
