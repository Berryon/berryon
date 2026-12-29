import {
  ApimartApiError,
  ApimartTimeoutError,
  defaultProviderFetch,
  fetchWithTimeout,
  type ProviderFetch,
  type ProviderFetchInit,
  readTimedResponseJson,
} from "./apimart-provider-http";
import { providerKeysBlocked } from "./desktop-cloud-session";
import {
  isRetryableProviderError,
  parseRetryAfterMs,
  withProviderRateLimitRetry,
} from "./provider-retry";

const APIMART_DEFAULT_BASE_URL = "https://api.apimart.ai";
const PRIVATE_AVATAR_PATH = "/v1/seedance2/private-avatar";
const PRIVATE_AVATAR_PROJECT_NAME = "default";
export const PRIVATE_AVATAR_REVIEW_TIMEOUT_MS = 90_000;
export const PRIVATE_AVATAR_REVIEW_POLL_INTERVAL_MS = 3_500;
export const PRIVATE_AVATAR_REQUEST_TIMEOUT_MS = 10_000;
const DEFAULT_NETWORK_RETRIES = 2;
const NETWORK_RETRY_BASE_DELAY_MS = 1_000;
const PRIVATE_AVATAR_ASSET_PATTERN = /^asset:\/\/asset-[A-Za-z0-9_-]+$/;

export type ApimartPrivateAvatarReview =
  | { kind: "approved"; assetUrls: string[]; reviewMs: number; taskId: string }
  | { kind: "refused"; reviewMs: number; taskId: string }
  | { kind: "timeout"; reviewMs: number; taskId: string | null };

export interface ApimartPrivateAvatarClientOptions {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: ProviderFetch;
  now?: () => number;
  pollIntervalMs?: number;
  requestTimeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
}

interface ApimartPrivateAvatarTask {
  error?: { message?: unknown };
  id?: unknown;
  result?: { failed_assets?: unknown; usable_assets?: unknown };
  status?: unknown;
}

interface ApimartPrivateAvatarTaskResponse {
  data?: ApimartPrivateAvatarTask;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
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

function readTaskId(json: unknown): string | null {
  const data = isRecord(json) ? json.data : undefined;
  if (!isRecord(data) || typeof data.id !== "string" || !data.id.trim()) return null;
  return data.id;
}

function readAssetUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const urls: string[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.asset_url !== "string") continue;
    if (!PRIVATE_AVATAR_ASSET_PATTERN.test(entry.asset_url)) continue;
    const status = typeof entry.status === "string" ? entry.status.toLowerCase() : undefined;
    if (status && status !== "active") continue;
    urls.push(entry.asset_url);
  }
  return urls;
}

function countAssets(value: unknown): number {
  return Array.isArray(value) ? value.length : 0;
}

export class ApimartPrivateAvatarClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: ProviderFetch;
  private readonly networkRetries: number;
  private readonly now: () => number;
  private readonly pollIntervalMs: number;
  private readonly requestTimeoutMs: number;
  private readonly sleepImpl: (ms: number) => Promise<void>;
  private readonly timeoutMs: number;

  constructor(private readonly options: ApimartPrivateAvatarClientOptions) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl || APIMART_DEFAULT_BASE_URL);
    this.fetchImpl = options.fetchImpl || defaultProviderFetch;
    this.networkRetries = DEFAULT_NETWORK_RETRIES;
    this.now = options.now || Date.now;
    this.pollIntervalMs = options.pollIntervalMs ?? PRIVATE_AVATAR_REVIEW_POLL_INTERVAL_MS;
    this.requestTimeoutMs = options.requestTimeoutMs ?? PRIVATE_AVATAR_REQUEST_TIMEOUT_MS;
    this.sleepImpl = options.sleep || sleep;
    this.timeoutMs = options.timeoutMs ?? PRIVATE_AVATAR_REVIEW_TIMEOUT_MS;
  }

  /**
   * Submit the photos for private-likeness review and wait for the provider verdict.
   * Returns the approved `asset://` refs, a refusal, or `timeout` when the review is
   * still processing at the deadline. Transport/provider failures throw.
   */
  async review(input: {
    userId: string;
    imageUrls: readonly string[];
  }): Promise<ApimartPrivateAvatarReview> {
    const startedAt = this.now();
    const deadlineMs = startedAt + this.timeoutMs;
    let taskId: string | null = null;
    try {
      taskId = await this.submit(input, deadlineMs);
      while (this.now() <= deadlineMs) {
        const task = await this.fetchTask(taskId, deadlineMs);
        const status = typeof task.status === "string" ? task.status.toLowerCase() : "";
        const usable = readAssetUrls(task.result?.usable_assets);
        const failed = countAssets(task.result?.failed_assets);

        if (status === "completed") {
          if (usable.length > 0 && failed === 0) {
            return {
              assetUrls: usable,
              kind: "approved",
              reviewMs: this.now() - startedAt,
              taskId,
            };
          }
          return { kind: "refused", reviewMs: this.now() - startedAt, taskId };
        }
        if (status === "failed" || status === "cancelled" || status === "refused") {
          return { kind: "refused", reviewMs: this.now() - startedAt, taskId };
        }

        const remaining = deadlineMs - this.now();
        if (remaining <= 0) break;
        await this.sleepImpl(Math.min(this.pollIntervalMs, remaining));
      }
    } catch (error) {
      if (error instanceof ApimartTimeoutError) {
        return { kind: "timeout", reviewMs: this.now() - startedAt, taskId };
      }
      throw error;
    }

    return { kind: "timeout", reviewMs: this.now() - startedAt, taskId };
  }

  private async submit(
    input: { userId: string; imageUrls: readonly string[] },
    deadlineMs: number,
  ): Promise<string> {
    const body = {
      assets: input.imageUrls.map((url, index) => ({
        name: `berryon-${input.userId}-${index + 1}`,
        url,
      })),
      asset_type: "Image",
      project_name: PRIVATE_AVATAR_PROJECT_NAME,
    };
    const json = await this.requestJsonWithRetry(
      `${this.baseUrl}${PRIVATE_AVATAR_PATH}`,
      {
        body: JSON.stringify(body),
        headers: {
          Authorization: `Bearer ${this.options.apiKey}`,
          "Content-Type": "application/json",
        },
        method: "POST",
      },
      deadlineMs,
    );
    const taskId = readTaskId(json);
    if (!taskId) {
      throw new ApimartApiError("APIMart private-avatar response did not include a task id");
    }
    return taskId;
  }

  private async fetchTask(taskId: string, deadlineMs: number): Promise<ApimartPrivateAvatarTask> {
    const url = `${this.baseUrl}/v1/tasks/${encodeURIComponent(taskId)}?language=zh`;
    const json = (await this.requestJsonWithRetry(
      url,
      {
        headers: { Authorization: `Bearer ${this.options.apiKey}` },
        method: "GET",
      },
      deadlineMs,
    )) as ApimartPrivateAvatarTaskResponse;
    const task = isRecord(json) ? json.data : undefined;
    if (!isRecord(task)) {
      throw new ApimartApiError(`APIMart status response did not include task data: ${taskId}`);
    }
    return task;
  }

  private async requestJsonWithRetry(
    url: string,
    init: ProviderFetchInit,
    deadlineMs: number,
  ): Promise<unknown> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await this.requestJsonOnce(url, init, deadlineMs);
      } catch (error) {
        if (
          error instanceof ApimartTimeoutError ||
          !isRetryableProviderError(error) ||
          attempt >= this.networkRetries
        ) {
          throw error;
        }
        const remaining = deadlineMs - this.now();
        if (remaining <= 0) throw error;
        const backoffMs = Math.min(
          NETWORK_RETRY_BASE_DELAY_MS * (attempt + 1),
          Math.max(0, remaining),
        );
        await this.sleepImpl(backoffMs);
      }
    }
  }

  private async requestJsonOnce(
    url: string,
    init: ProviderFetchInit,
    deadlineMs: number,
  ): Promise<unknown> {
    const label = `APIMart ${init.method ?? "GET"} ${new URL(url).pathname}`;
    return withProviderRateLimitRetry(
      async () => {
        const timed = await fetchWithTimeout(this.fetchImpl, url, init, {
          deadlineMs,
          label,
          requestTimeoutMs: this.requestTimeoutMs,
        });
        const response = timed.response;
        const json = await readTimedResponseJson(timed, {
          deadlineMs,
          label,
          requestTimeoutMs: this.requestTimeoutMs,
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
      { label },
    );
  }
}

export function isApimartPrivateAvatarConfigured(): boolean {
  return Boolean(providerKeysBlocked() ? undefined : process.env.APIMART_API_KEY);
}

/** Server-only entry point used by the marketing private-avatar route. */
export async function reviewPrivateAvatar(input: {
  imageUrls: readonly string[];
  userId: string;
}): Promise<ApimartPrivateAvatarReview> {
  const apiKey = providerKeysBlocked() ? undefined : process.env.APIMART_API_KEY;
  if (!apiKey) throw new ApimartApiError("APIMART_API_KEY is not configured");
  const client = new ApimartPrivateAvatarClient({
    apiKey,
    baseUrl: process.env.APIMART_BASE_URL,
  });
  return client.review(input);
}
