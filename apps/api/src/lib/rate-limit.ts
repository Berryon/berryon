import { getSecurityPolicyOverrides, type RateLimitBucket } from "./security-policy-registry";

/**
 * Simple in-memory rate limiter
 * Uses sliding window algorithm for accurate rate limiting
 */

interface RateLimitEntry {
  timestamps: number[];
  head: number;
  expiresAt: number;
}

export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number; // Max requests per window
}

const store = new Map<string, RateLimitEntry>();

const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store.entries()) {
    if (entry.expiresAt <= now) {
      store.delete(key);
    }
  }
}, CLEANUP_INTERVAL_MS).unref();

const RATE_LIMIT_KEY_PREFIXES: ReadonlyArray<readonly [string, RateLimitBucket]> = [
  ["global:", "global"],
  ["review-sync:", "review-sync"],
  ["auth:", "auth"],
  ["signup-rewards:", "signup-rewards"],
  ["registration-attribution:", "registration-attribution"],
  ["api:user:", "api-user"],
  ["checkout:", "checkout"],
  ["webhook:", "webhook"],
  ["ai-gen:", "ai-generation"],
  ["presign:s:", "presign-second"],
  ["presign:m:", "presign-minute"],
  ["presign:h:", "presign-hour"],
];

function inferRateLimitBucket(key: string): RateLimitBucket | null {
  for (const [prefix, bucket] of RATE_LIMIT_KEY_PREFIXES) {
    if (key.startsWith(prefix)) return bucket;
  }
  return null;
}

export function resolveRateLimit(
  bucket: RateLimitBucket,
  fallback: RateLimitConfig,
): RateLimitConfig {
  return getSecurityPolicyOverrides().rateLimit?.resolveLimit?.(bucket, fallback) ?? fallback;
}

/**
 * Check if a request should be rate limited
 * @param key Unique identifier (e.g., IP + userId)
 * @param config Rate limit configuration
 * @returns Object with limited status and remaining requests
 */
export function checkRateLimit(
  key: string,
  config: RateLimitConfig,
): { limited: boolean; remaining: number; resetMs: number } {
  const bucket = inferRateLimitBucket(key);
  const effectiveConfig = bucket ? resolveRateLimit(bucket, config) : config;
  const now = Date.now();
  const windowStart = now - effectiveConfig.windowMs;

  let entry = store.get(key);
  if (!entry) {
    entry = { timestamps: [], head: 0, expiresAt: now + effectiveConfig.windowMs };
    store.set(key, entry);
  }

  // Advance head pointer past expired timestamps without reallocating on every request
  const timestamps = entry.timestamps;
  let head = entry.head;
  while (head < timestamps.length && timestamps[head] <= windowStart) {
    head++;
  }
  if (head > 0 && (head === timestamps.length || (head >= 64 && head * 2 >= timestamps.length))) {
    entry.timestamps = head === timestamps.length ? [] : timestamps.slice(head);
    entry.head = 0;
  } else {
    entry.head = head;
  }

  const activeCount = entry.timestamps.length - entry.head;

  if (activeCount >= effectiveConfig.maxRequests) {
    const oldestInWindow = entry.timestamps[entry.head];
    const resetMs = oldestInWindow + effectiveConfig.windowMs - now;
    return {
      limited: true,
      remaining: 0,
      resetMs: Math.max(0, resetMs),
    };
  }

  entry.timestamps.push(now);
  entry.expiresAt = now + effectiveConfig.windowMs;

  return {
    limited: false,
    remaining: effectiveConfig.maxRequests - (activeCount + 1),
    resetMs: effectiveConfig.windowMs,
  };
}

export const API_USER_LIMIT: RateLimitConfig = {
  windowMs: 60 * 1000,
  maxRequests: 100,
};

export const GLOBAL_IP_LIMIT: RateLimitConfig = {
  windowMs: 60 * 1000,
  maxRequests: 200,
};

export const CHECKOUT_LIMIT: RateLimitConfig = {
  windowMs: 60 * 60 * 1000,
  maxRequests: 5,
};

/**
 * Webhook rate limit per IP
 * 100 requests per minute (Stripe sends multiple events)
 */
export const WEBHOOK_LIMIT: RateLimitConfig = {
  windowMs: 60 * 1000,
  maxRequests: 100,
};

/**
 * AI generation burst guard per user.
 * Cost and queue pressure are primarily controlled by balance + active task
 * limits; this only stops runaway request loops and accidental rapid-fire
 * submits.
 */
export const AI_GENERATION_LIMIT: RateLimitConfig = {
  windowMs: 60 * 1000,
  maxRequests: 60,
};

/**
 * Auth endpoint rate limit per IP.
 * Stops credential stuffing / sign-up spam against Better Auth handlers.
 */
export const AUTH_IP_LIMIT: RateLimitConfig = {
  windowMs: 60 * 1000,
  maxRequests: 10,
};

/**
 * Each user's request must pass the burst (5/sec), sustained (40/min), and cost (120/h) limits.
 * The 5/sec limit leaves room for the frontend's three concurrent uploads.
 */
export const PRESIGN_LIMIT_HOUR: RateLimitConfig = {
  windowMs: 60 * 60 * 1000,
  maxRequests: 120,
};

export const PRESIGN_LIMIT_MINUTE: RateLimitConfig = {
  windowMs: 60 * 1000,
  maxRequests: 40,
};

export const PRESIGN_LIMIT_SECOND: RateLimitConfig = {
  windowMs: 1000,
  maxRequests: 5,
};

export function getApiUserRateLimitKey(userId: string): string {
  return `api:user:${userId}`;
}

export function getGlobalIpRateLimitKey(ip: string): string {
  return `global:${ip}`;
}

export function getCheckoutRateLimitKey(userId: string): string {
  return `checkout:${userId}`;
}

export function getWebhookRateLimitKey(ip: string): string {
  return `webhook:${ip}`;
}

export function getAIGenerationRateLimitKey(userId: string): string {
  return `ai-gen:${userId}`;
}

/**
 * Generate rate limit key for presigned uploads per user
 * @param userId User identifier
 * @param window Time window: "s" for second, "m" for minute, "h" for hour
 */
export function getPresignRateLimitKey(userId: string, window: "s" | "m" | "h"): string {
  return `presign:${window}:${userId}`;
}

/** Test-only: clear the in-memory rate limit store. */
export function resetRateLimitStore(): void {
  store.clear();
}

/**
 * Trust CF-Connecting-IP, then X-Real-IP, then the first X-Forwarded-For entry.
 * Requires Cloudflare or a trusted proxy because clients can spoof forwarded values.
 */
export function getClientIp(headers: Headers): string {
  // Cloudflare always sets this to the real client IP
  const cfIp = headers.get("cf-connecting-ip");
  if (cfIp) {
    return cfIp.trim();
  }

  // Hosting platforms may set X-Real-IP
  const realIp = headers.get("x-real-ip");
  if (realIp) {
    return realIp.trim();
  }

  // Fall back to X-Forwarded-For (first IP only)
  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0];
    return firstIp.trim();
  }

  return "unknown";
}
