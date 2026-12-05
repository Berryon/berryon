import type { MiddlewareHandler } from "hono";
import { checkRateLimit, getClientIp, type RateLimitConfig } from "../lib/rate-limit";
import { errors } from "../lib/response";

// Build a rate-limit middleware keyed by client IP.
// Use this for unauthenticated paths (global guard, /api/auth/*).
// For per-user limits inside a handler, call checkRateLimit directly with userId.
export function ipRateLimit(prefix: string, config: RateLimitConfig): MiddlewareHandler {
  return async (c, next) => {
    const ip = getClientIp(c.req.raw.headers);
    // ponytail: 1 Hz review polling supports about 20 viewers behind one NAT.
    // Use push transport if larger review rooms need a higher sustained budget.
    const reviewSync = prefix === "global" && c.req.path === "/api/project-review/sync";
    const key = `${reviewSync ? "review-sync" : prefix}:ip:${ip}`;
    const result = checkRateLimit(
      key,
      reviewSync ? { windowMs: 60_000, maxRequests: 1_200 } : config,
    );
    if (result.limited) {
      c.header("Retry-After", Math.ceil(result.resetMs / 1000).toString());
      return errors.tooManyRequests(c);
    }
    await next();
  };
}
