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
  const record = getErrorRecord(error);
  const retryAfterMs = record?.retryAfterMs;
  return typeof retryAfterMs === "number" && Number.isFinite(retryAfterMs)
    ? clampRetryDelay(retryAfterMs)
    : undefined;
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
  if (!(error instanceof Error)) return false;
  const record = getErrorRecord(error);
  const status = record?.status;
  const message = error.message.toLowerCase();

  return (
    status === 429 ||
    message.includes("429") ||
    message.includes("rate limit") ||
    message.includes("too many requests") ||
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("temporarily unavailable") ||
    message.includes("econnreset") ||
    message.includes("network")
  );
}

export function isProviderRateLimitError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const record = getErrorRecord(error);
  const status = record?.status;
  const message = error.message.toLowerCase();
  return status === 429 || message.includes("429") || message.includes("rate limit");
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
  },
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const initialBackoffMs = options.initialBackoffMs ?? 2_000;
  const maxBackoffMs = options.maxBackoffMs ?? 15_000;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      if (!isProviderRateLimitError(error) || attempt === maxRetries) {
        throw error;
      }

      const retryAfterMs = getRetryAfterFromError(error);
      const backoffMs = retryAfterMs ?? Math.min(maxBackoffMs, initialBackoffMs * 2 ** attempt);
      console.warn(
        `[provider] ${options.label} hit rate limit, retrying in ${backoffMs}ms (attempt ${attempt + 1}/${maxRetries})`,
      );
      await sleep(backoffMs);
    }
  }

  throw new Error(`${options.label} failed after provider rate-limit retries`);
}
