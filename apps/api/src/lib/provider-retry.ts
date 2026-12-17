const DEFAULT_PROVIDER_RETRY_DELAYS_MS = [30_000, 120_000, 300_000] as const;
const MIN_RETRY_DELAY_MS = 1_000;
const MAX_RETRY_DELAY_MS = 10 * 60_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function clampRetryDelay(ms: number): number {
  return Math.min(MAX_RETRY_DELAY_MS, Math.max(MIN_RETRY_DELAY_MS, Math.ceil(ms)));
}

function getErrorRecord(error: unknown): Record<string, unknown> | null {
  return typeof error === "object" && error !== null ? (error as Record<string, unknown>) : null;
}

function getRetryAfterFromError(error: unknown): number | undefined {
  for (const candidate of getErrorChain(error)) {
    const retryAfterMs = getErrorRecord(candidate)?.retryAfterMs;
    if (typeof retryAfterMs === "number" && Number.isFinite(retryAfterMs)) {
      return clampRetryDelay(retryAfterMs);
    }
  }
  return undefined;
}

const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);
const RETRYABLE_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "EPIPE",
  "EAI_AGAIN",
  "ETIMEDOUT",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_SOCKET",
]);
const RETRYABLE_MESSAGE_PARTS = [
  "429",
  "fetch failed",
  "network",
  "rate limit",
  "socket hang up",
  "temporarily unavailable",
  "timed out",
  "timeout",
  "too many requests",
] as const;
const MAX_ERROR_CAUSE_DEPTH = 6;

function getErrorChain(error: unknown): unknown[] {
  const chain: unknown[] = [];
  const seen = new Set<unknown>();
  let current: unknown = error;

  while (current != null && chain.length < MAX_ERROR_CAUSE_DEPTH && !seen.has(current)) {
    chain.push(current);
    seen.add(current);
    current = getErrorRecord(current)?.cause;
  }

  return chain;
}

function readStatus(record: Record<string, unknown> | null): number | undefined {
  const direct = record?.status ?? record?.statusCode;
  if (typeof direct === "number") return direct;
  const responseStatus = getErrorRecord(record?.response)?.status;
  return typeof responseStatus === "number" ? responseStatus : undefined;
}

function readCode(record: Record<string, unknown> | null): string | undefined {
  const code = record?.code;
  return typeof code === "string" ? code.toUpperCase() : undefined;
}

function readMessage(error: unknown): string {
  if (error instanceof Error) return error.message.toLowerCase();
  const message = getErrorRecord(error)?.message;
  return typeof message === "string" ? message.toLowerCase() : "";
}

export function parseRetryAfterMs(
  retryAfterHeader: string | null | undefined,
  message?: string,
): number | undefined {
  if (retryAfterHeader) {
    const seconds = Number(retryAfterHeader);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return clampRetryDelay(seconds * 1000);
    }

    const dateMs = Date.parse(retryAfterHeader);
    if (Number.isFinite(dateMs)) {
      return clampRetryDelay(dateMs - Date.now());
    }
  }

  const text = message?.toLowerCase();
  if (!text) return undefined;

  const match = text.match(/(\d+(?:\.\d+)?)\s*(?:秒|秒钟|s|sec|secs|second|seconds)/i);
  if (!match) return undefined;

  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds >= 0 ? clampRetryDelay(seconds * 1000) : undefined;
}

export function isRetryableProviderError(error: unknown): boolean {
  if (isApimartTimeoutError(error)) {
    return false;
  }
  return getErrorChain(error).some((candidate) => {
    const record = getErrorRecord(candidate);
    const status = readStatus(record);
    const code = readCode(record);
    const message = readMessage(candidate);
    return (
      (status !== undefined && RETRYABLE_STATUSES.has(status)) ||
      (code !== undefined && RETRYABLE_CODES.has(code)) ||
      RETRYABLE_MESSAGE_PARTS.some((part) => message.includes(part))
    );
  });
}

function isApimartTimeoutError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "ApimartTimeoutError"
  );
}

export function isProviderRateLimitError(error: unknown): boolean {
  if (isApimartTimeoutError(error)) return false;
  return getErrorChain(error).some((candidate) => {
    const status = readStatus(getErrorRecord(candidate));
    const message = readMessage(candidate);
    return status === 429 || message.includes("429") || message.includes("rate limit");
  });
}

export function getProviderRetryDelayMs(error: unknown, attemptCount: number): number {
  const retryAfterMs = getRetryAfterFromError(error);
  const index = Math.max(
    0,
    Math.min(DEFAULT_PROVIDER_RETRY_DELAYS_MS.length - 1, attemptCount - 1),
  );
  const fallbackDelayMs = DEFAULT_PROVIDER_RETRY_DELAYS_MS[index];
  return retryAfterMs ? Math.max(retryAfterMs, fallbackDelayMs) : fallbackDelayMs;
}

export async function withProviderRateLimitRetry<T>(
  fn: () => Promise<T>,
  options: {
    label: string;
    maxRetries?: number;
    initialBackoffMs?: number;
    maxBackoffMs?: number;
    statusPollDeadlineMs?: number;
  },
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const initialBackoffMs = options.initialBackoffMs ?? 2_000;
  const maxBackoffMs = options.maxBackoffMs ?? 15_000;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      const deadline = options.statusPollDeadlineMs;
      const rateLimited = isProviderRateLimitError(error);
      const transientPollFailure =
        deadline !== undefined &&
        (isApimartTimeoutError(error) ||
          (getErrorRecord(error)?.name !== "ApimartApiError" && isRetryableProviderError(error)));
      if ((!rateLimited && !transientPollFailure) || attempt === maxRetries) throw error;

      const retryAfterMs = getRetryAfterFromError(error);
      const backoffMs = retryAfterMs ?? Math.min(maxBackoffMs, initialBackoffMs * 2 ** attempt);
      if (deadline !== undefined && deadline - Date.now() <= backoffMs) throw error;
      const reason = rateLimited ? "hit rate limit" : "status request failed";
      console.warn(
        `[provider] ${options.label} ${reason}, retrying in ${backoffMs}ms (attempt ${attempt + 1}/${maxRetries})`,
      );
      await sleep(backoffMs);
    }
  }

  throw new Error(`${options.label} failed after provider rate-limit retries`);
}
