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
  windowMs: number; // Time window in milliseconds
  maxRequests: number; // Max requests per window
}

// In-memory store for rate limit data
const store = new Map<string, RateLimitEntry>();

// Cleanup interval (every 5 minutes)
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

// Start cleanup timer
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store.entries()) {
    // Remove entries with no recent timestamps
    if (entry.expiresAt <= now) {
      store.delete(key);
    }
  }
}, CLEANUP_INTERVAL_MS).unref();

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
  const now = Date.now();
  const windowStart = now - config.windowMs;

  // Get or create entry
  let entry = store.get(key);
  if (!entry) {
    entry = { timestamps: [], head: 0, expiresAt: now + config.windowMs };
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

  // Check if limit exceeded
  if (activeCount >= config.maxRequests) {
    const oldestInWindow = entry.timestamps[entry.head];
    const resetMs = oldestInWindow + config.windowMs - now;
    return {
      limited: true,
      remaining: 0,
      resetMs: Math.max(0, resetMs),
    };
  }

  // Add current timestamp
  entry.timestamps.push(now);
  entry.expiresAt = now + config.windowMs;

  return {
    limited: false,
    remaining: config.maxRequests - (activeCount + 1),
    resetMs: config.windowMs,
  };
}

// =============================================================================
// Common Rate Limit Configurations
// =============================================================================

/**
 * API rate limit per user
 * 100 requests per minute
 */
export const API_USER_LIMIT: RateLimitConfig = {
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 100,
};

/**
 * Stricter global rate limit per IP
 * 200 requests per IP per minute
 */
export const GLOBAL_IP_LIMIT: RateLimitConfig = {
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 200,
};

/**
 * Checkout rate limit per user
 * 5 checkout attempts per hour
 */
export const CHECKOUT_LIMIT: RateLimitConfig = {
  windowMs: 60 * 60 * 1000, // 1 hour
  maxRequests: 5,
};

/**
 * Webhook rate limit per IP
 * 100 requests per minute (Stripe sends multiple events)
 */
export const WEBHOOK_LIMIT: RateLimitConfig = {
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 100,
};

/**
 * AI generation burst guard per user.
 * Cost and queue pressure are primarily controlled by credits + active task
 * limits; this only stops runaway request loops and accidental rapid-fire
 * submits.
 */
export const AI_GENERATION_LIMIT: RateLimitConfig = {
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 12,
};

/**
 * Auth endpoint rate limit per IP.
 * Stops credential stuffing / sign-up spam against Better Auth handlers.
 */
export const AUTH_IP_LIMIT: RateLimitConfig = {
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 10,
};

/**
 * Presigned upload URL rate limits per user.
 * All three windows are checked; the request fails if any is exceeded.
 * - 5/sec: stops microsecond-level burst loops (DDoS shape) before the
 *   minute window has had time to react.
 * - 40/min: smooths a sustained scripted upload pattern.
 * - 120/h: caps total cost from a long-running attacker.
 * Frontend MAX_CONCURRENT_UPLOADS is 3, so the second window has 2 of
 * headroom for legitimate parallel uploads.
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

// =============================================================================
// Rate Limit Key Generators
// =============================================================================

/**
 * Generate rate limit key for API requests by user
 */
export function getApiUserRateLimitKey(userId: string): string {
  return `api:user:${userId}`;
}

/**
 * Generate global IP rate limit key
 */
export function getGlobalIpRateLimitKey(ip: string): string {
  return `global:${ip}`;
}

/**
 * Generate rate limit key for checkout
 */
export function getCheckoutRateLimitKey(userId: string): string {
  return `checkout:${userId}`;
}

/**
 * Generate rate limit key for webhooks
 */
export function getWebhookRateLimitKey(ip: string): string {
  return `webhook:${ip}`;
}

/**
 * Generate rate limit key for AI generation
 */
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

// =============================================================================
// IP Address Utilities
// =============================================================================

/**
 * Get real client IP from request headers
 *
 * Priority order (most trusted first):
 * 1. CF-Connecting-IP (Cloudflare - most reliable when behind Cloudflare)
 * 2. X-Real-IP (commonly set by reverse proxies)
 * 3. First IP in X-Forwarded-For (can be spoofed if not behind trusted proxy)
 *
 * Note: This function assumes the service is behind Cloudflare or a trusted proxy.
 */
export function getClientIp(headers: Headers): string {
  // Cloudflare always sets this to the real client IP
  const cfIp = headers.get("cf-connecting-ip");
  if (cfIp) {
    return cfIp.trim();
  }

  // Zeabur/other platforms may set X-Real-IP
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
