import { type Dispatcher, EnvHttpProxyAgent, type FormData, fetch as undiciFetch } from "undici";
import { getActiveMediaByok } from "./media-byok-context";
import { parseRetryAfterMs } from "./provider-retry";

export class ApimartApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly code?: number,
    public readonly type?: string,
    public readonly retryAfterMs?: number,
    /** APIMart `data.error` of a failed task; classify it with `getApimartFailureErrorCode`. */
    public readonly taskError?: unknown,
  ) {
    super(message);
    this.name = "ApimartApiError";
  }
}

export class ApimartTimeoutError extends ApimartApiError {
  constructor(message: string) {
    super(message);
    this.name = "ApimartTimeoutError";
  }
}

export type ProviderFetchInit = {
  method?: string;
  headers?: Record<string, string>;
  body?: string | FormData;
  dispatcher?: Dispatcher;
  signal?: AbortSignal;
};

export type ProviderFetch = (url: string, init?: ProviderFetchInit) => Promise<Response>;

const MIN_UPLOAD_BYTES_PER_MS = 16;

let proxyDispatcher: EnvHttpProxyAgent | undefined;
let proxyDispatcherInitialized = false;

function getProxyDispatcher(): EnvHttpProxyAgent | undefined {
  if (!proxyDispatcherInitialized) {
    proxyDispatcherInitialized = true;
    const hasProxy = Boolean(
      process.env.HTTPS_PROXY ||
        process.env.https_proxy ||
        process.env.HTTP_PROXY ||
        process.env.http_proxy ||
        process.env.ALL_PROXY ||
        process.env.all_proxy,
    );
    proxyDispatcher = hasProxy ? new EnvHttpProxyAgent() : undefined;
  }
  return proxyDispatcher;
}

export const defaultProviderFetch: ProviderFetch = async (url, init) => {
  const signal = getActiveMediaByok()?.signal;
  if (signal)
    init = { ...init, signal: init?.signal ? AbortSignal.any([signal, init.signal]) : signal };
  const response = await undiciFetch(url, init as Parameters<typeof undiciFetch>[1]);
  return response as unknown as Response;
};

export interface TimedResponse {
  response: Response;
  /** Physically abort the in-flight request or body read. */
  abort: () => void;
  /** Absolute deadline shared by the headers and body phases of this request. */
  requestDeadlineMs: number;
}

export interface RequestTimeBudget {
  /** Per-request ceiling (headers + body). */
  requestTimeoutMs: number;
  /** Overall task deadline (entry + hard timeout). */
  deadlineMs: number;
  label: string;
}

function remainingBudget(budget: RequestTimeBudget): number {
  return budget.deadlineMs - Date.now();
}

function isAbortLike(error: unknown): boolean {
  if (error instanceof Error && error.name === "AbortError") return true;
  if (typeof error === "object" && error !== null) {
    const record = error as { name?: unknown };
    return record.name === "AbortError" || record.name === "TimeoutError";
  }
  return false;
}

function uploadAllowanceMs(body: ProviderFetchInit["body"]): number {
  let bytes = 0;
  if (typeof body === "string") bytes = body.length;
  else for (const [, value] of body ?? []) bytes += typeof value === "string" ? 0 : value.size;
  return bytes / MIN_UPLOAD_BYTES_PER_MS;
}

/**
 * Fetch with a per-request ceiling and an overall task deadline. Inline media extends the ceiling
 * so a self-hosted server on a slow uplink can finish sending it. The timer only guards the
 * headers; readTimedResponseBody / readTimedResponseJson guard the body read and abort a stream
 * that stalls after its headers.
 */
export async function fetchWithTimeout(
  fetchFn: ProviderFetch,
  url: string,
  init: ProviderFetchInit,
  budget: RequestTimeBudget,
): Promise<TimedResponse> {
  const remaining = remainingBudget(budget);
  if (remaining <= 0) {
    throw new ApimartTimeoutError(`${budget.label} timed out before request: ${url}`);
  }

  const controller = new AbortController();
  const requestDeadlineMs = Math.min(
    Date.now() + Math.max(0, budget.requestTimeoutMs) + uploadAllowanceMs(init.body),
    budget.deadlineMs,
  );
  const timeoutMs = Math.max(0, requestDeadlineMs - Date.now());
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(url, {
      ...init,
      dispatcher: getProxyDispatcher(),
      signal: controller.signal,
    });
    clearTimeout(timer);
    return {
      response,
      abort: () => controller.abort(),
      requestDeadlineMs,
    };
  } catch (error) {
    clearTimeout(timer);
    if (controller.signal.aborted) {
      throw new ApimartTimeoutError(`${budget.label} timed out after ${timeoutMs}ms: ${url}`);
    }
    throw error;
  }
}

function withBodyDeadline<T>(read: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => {
        reject(new ApimartTimeoutError(`${label} timed out after ${timeoutMs}ms`));
      },
      Math.max(0, timeoutMs),
    );

    read.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function readTimed(
  timed: TimedResponse,
  budget: RequestTimeBudget,
  read: () => Promise<unknown>,
) {
  const remaining = remainingBudget(budget);
  if (remaining <= 0) {
    timed.abort();
    throw new ApimartTimeoutError(`${budget.label} timed out before response body read`);
  }

  const bodyTimeoutMs = Math.max(
    0,
    Math.min(
      timed.requestDeadlineMs - Date.now(),
      budget.requestTimeoutMs,
      remainingBudget(budget),
    ),
  );
  if (bodyTimeoutMs <= 0) {
    timed.abort();
    throw new ApimartTimeoutError(`${budget.label} timed out before response body read`);
  }
  try {
    return await withBodyDeadline(read(), bodyTimeoutMs, budget.label);
  } catch (error) {
    timed.abort();
    if (error instanceof ApimartTimeoutError) throw error;
    if (isAbortLike(error)) {
      throw new ApimartTimeoutError(`${budget.label} was aborted while reading the response body`);
    }
    throw error;
  }
}

/** Read a raw response body with the same hard-deadline guarantee. */
export async function readTimedResponseBody(
  timed: TimedResponse,
  budget: RequestTimeBudget,
): Promise<ArrayBuffer> {
  const buffer = (await readTimed(timed, budget, () =>
    timed.response.arrayBuffer(),
  )) as ArrayBuffer;
  return buffer;
}

/** Read and parse a JSON response body with the same hard-deadline guarantee. */
export async function readTimedResponseJson(
  timed: TimedResponse,
  budget: RequestTimeBudget,
): Promise<unknown> {
  return readTimed(timed, budget, async () => {
    const text = (await timed.response.text()) as string;
    if (!text) return null;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new ApimartApiError(
        `APIMart returned non-JSON response: ${text.slice(0, 200)}`,
        timed.response.status,
        undefined,
        undefined,
        parseRetryAfterMs(timed.response.headers.get("retry-after")),
      );
    }
  });
}
