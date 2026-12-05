export const NO_RETRY_SIDE_EFFECT = {
  // Cloudflare Workflows rejects `retries.limit = 0` and requires `delay`.
  // `limit: 1` still means exactly one attempt: the step never retries, which
  // preserves I4 (one accepted provider request identity per attempt).
  retries: { limit: 1, delay: "1 second", backoff: "constant" },
} as const;

export const RETRY_SAFE_PROVIDER_READ = {
  retries: {
    limit: 3,
    delay: "5 seconds",
    backoff: "exponential",
  },
} as const;

export const RETRY_SAFE_DATABASE_READ = {
  retries: {
    limit: 2,
    delay: "2 seconds",
    backoff: "exponential",
  },
} as const;

export const IDEMPOTENT_DATABASE_WRITE = {
  retries: {
    limit: 3,
    delay: "2 seconds",
    backoff: "exponential",
  },
} as const;

export const IDEMPOTENT_EXTERNAL_WRITE = {
  retries: {
    limit: 2,
    delay: "5 seconds",
    backoff: "exponential",
  },
} as const;
