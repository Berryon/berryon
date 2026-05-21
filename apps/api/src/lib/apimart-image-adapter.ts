import { type Dispatcher, EnvHttpProxyAgent, fetch as undiciFetch } from "undici";
import type {
  GenerateImageParams,
  GenerateImageResult,
  GenerateMultipleImagesResult,
} from "./gemini-ai";

const APIMART_DEFAULT_BASE_URL = "https://api.apimart.ai";
const APIMART_NANO_BANANA_2_MODEL = "gemini-3.1-flash-image-preview";
const DEFAULT_POLL_INTERVAL_MS = 2_000;
const DEFAULT_TIMEOUT_MS = 600_000;

const IMAGE_SIZE_PIXELS: Record<string, number> = {
  "0.5K": 512,
  "1K": 1024,
  "2K": 2048,
  "3K": 3072,
  "4K": 4096,
};

const APIMART_IMAGE_MODEL_MAP: Record<string, string> = {
  "nano-banana-2": APIMART_NANO_BANANA_2_MODEL,
};

export interface ApimartImageGenerationBody {
  model: string;
  prompt: string;
  size?: string;
  resolution: string;
  n: number;
  image_urls?: string[];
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

type FetchInit = {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  dispatcher?: Dispatcher;
};

type FetchLike = (url: string, init?: FetchInit) => Promise<Response>;

export class ApimartApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly code?: number,
    public readonly type?: string,
  ) {
    super(message);
    this.name = "ApimartApiError";
  }
}

export interface ApimartImageGenerationAdapterOptions {
  apiKey: string;
  baseUrl?: string;
  fetch?: FetchLike;
  pollIntervalMs?: number;
  timeoutMs?: number;
}

function getProxyEnv(): boolean {
  return Boolean(
    process.env.HTTPS_PROXY ||
      process.env.https_proxy ||
      process.env.HTTP_PROXY ||
      process.env.http_proxy ||
      process.env.ALL_PROXY ||
      process.env.all_proxy,
  );
}

let proxyDispatcher: EnvHttpProxyAgent | undefined;
let proxyDispatcherInitialized = false;

function getProxyDispatcher(): EnvHttpProxyAgent | undefined {
  if (!proxyDispatcherInitialized) {
    proxyDispatcherInitialized = true;
    proxyDispatcher = getProxyEnv() ? new EnvHttpProxyAgent() : undefined;
  }
  return proxyDispatcher;
}

const defaultFetch: FetchLike = (url, init) =>
  undiciFetch(url, init as Parameters<typeof undiciFetch>[1]) as Promise<Response>;

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getApimartModel(modelId: string | undefined): string {
  const internalModel = modelId || "nano-banana-2";
  const apimartModel = APIMART_IMAGE_MODEL_MAP[internalModel];
  if (!apimartModel) {
    throw new Error(`Model ${internalModel} is not supported by APIMart image adapter`);
  }
  return apimartModel;
}

export function canApimartExecuteModel(modelId: string): boolean {
  return modelId in APIMART_IMAGE_MODEL_MAP;
}

function normalizeImageReference(image: string): string {
  if (image.startsWith("http://") || image.startsWith("https://") || image.startsWith("data:")) {
    return image;
  }
  return `data:image/png;base64,${image}`;
}

export function buildApimartImageGenerationBody(
  params: GenerateImageParams,
): ApimartImageGenerationBody {
  const prompt = params.negativePrompt
    ? `${params.prompt}\n\nAvoid: ${params.negativePrompt}`
    : params.prompt;
  const body: ApimartImageGenerationBody = {
    model: getApimartModel(params.model),
    prompt,
    resolution: params.imageSize || "1K",
    n: params.numberOfImages || 1,
  };

  const aspectRatio = params.aspectRatio || "1:1";
  if (aspectRatio !== "auto") {
    body.size = aspectRatio;
  }

  if (params.referenceImages?.length) {
    body.image_urls = params.referenceImages.map(normalizeImageReference);
  }

  return body;
}

function calculateDimensions(
  aspectRatio: string | undefined,
  imageSize: string | undefined,
): { width: number; height: number } {
  const baseSize = IMAGE_SIZE_PIXELS[imageSize || "1K"] || 1024;
  const [wRatio, hRatio] = (aspectRatio || "1:1").split(":").map(Number);
  if (!wRatio || !hRatio) {
    return { width: baseSize, height: baseSize };
  }
  if (wRatio >= hRatio) {
    return { width: baseSize, height: Math.round((baseSize * hRatio) / wRatio) };
  }
  return { width: Math.round((baseSize * wRatio) / hRatio), height: baseSize };
}

async function parseJsonResponse(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new ApimartApiError(`APIMart returned non-JSON response: ${text.slice(0, 200)}`);
  }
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
  private readonly fetch: FetchLike;
  private readonly pollIntervalMs: number;
  private readonly timeoutMs: number;

  constructor(private readonly options: ApimartImageGenerationAdapterOptions) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl || APIMART_DEFAULT_BASE_URL);
    this.fetch = options.fetch || defaultFetch;
    this.pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async generateImages(params: GenerateImageParams): Promise<GenerateMultipleImagesResult> {
    const startTime = Date.now();
    const requestBody = buildApimartImageGenerationBody(params);
    const taskId = await this.submitGeneration(requestBody);
    params.onProviderRequestId?.(taskId);

    const task = await this.pollTask(taskId);
    const imageUrls = extractCompletedImageUrls(task);
    if (imageUrls.length === 0) {
      throw new ApimartApiError(`APIMart task ${taskId} completed without image URLs`);
    }

    const dimensions = calculateDimensions(params.aspectRatio, params.imageSize);
    const images = await Promise.all(
      imageUrls.map((url, index) => this.downloadImage(url, dimensions, startTime, index)),
    );

    return {
      images,
      totalDurationMs: Date.now() - startTime,
      providerRequestId: taskId,
    };
  }

  private async submitGeneration(body: ApimartImageGenerationBody): Promise<string> {
    const json = await this.requestJson(`${this.baseUrl}/v1/images/generations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.options.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    return parseSubmittedTaskId(json);
  }

  private async pollTask(taskId: string): Promise<ApimartTaskResponse["data"]> {
    const deadline = Date.now() + this.timeoutMs;
    const statusUrl = `${this.baseUrl}/v1/tasks/${encodeURIComponent(taskId)}?language=zh`;

    while (Date.now() <= deadline) {
      const json = (await this.requestJson(statusUrl, {
        method: "GET",
        headers: { Authorization: `Bearer ${this.options.apiKey}` },
      })) as ApimartTaskResponse;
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

      await sleep(Math.min(this.pollIntervalMs, Math.max(0, deadline - Date.now())));
    }

    throw new ApimartApiError(`APIMart task ${taskId} timed out after ${this.timeoutMs}ms`);
  }

  private async downloadImage(
    url: string,
    dimensions: { width: number; height: number },
    startTime: number,
    index: number,
  ): Promise<GenerateImageResult> {
    const response = await this.fetch(url, {
      method: "GET",
      headers: {
        "User-Agent": "Berryon/1.0 (+apimart-download)",
        Accept: "image/*,*/*",
      },
      dispatcher: getProxyDispatcher(),
    });
    if (!response.ok) {
      throw new ApimartApiError(`Failed to download APIMart image ${index}: ${response.status}`);
    }

    return {
      imageData: Buffer.from(await response.arrayBuffer()),
      width: dimensions.width,
      height: dimensions.height,
      mimeType: response.headers.get("content-type") || "image/png",
      durationMs: Date.now() - startTime,
    };
  }

  private async requestJson(url: string, init: FetchInit): Promise<unknown> {
    const response = await this.fetch(url, { ...init, dispatcher: getProxyDispatcher() });
    const json = await parseJsonResponse(response);
    const apiError = getApiError(json);
    if (!response.ok || apiError) {
      throw new ApimartApiError(
        apiError?.message || `APIMart request failed with HTTP ${response.status}`,
        response.status,
        apiError?.code,
        apiError?.type,
      );
    }
    return json;
  }
}
