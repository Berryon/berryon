import type { MiddlewareHandler } from "hono";
import {
  type RateLimitConfig,
  checkRateLimit,
  getClientIp,
} from "../lib/rate-limit";
import { errors } from "../lib/response";

// Build a rate-limit middleware keyed by client IP.
// Use this for unauthenticated paths (global guard, /api/auth/*).
// For per-user limits inside a handler, call checkRateLimit directly with userId.
export function ipRateLimit(
  prefix: string,
  config: RateLimitConfig,
): MiddlewareHandler {
  return async (c, next) => {
    const ip = getClientIp(c.req.raw.headers);
    const key = `${prefix}:ip:${ip}`;
    const result = checkRateLimit(key, config);
    if (result.limited) {
      c.header("Retry-After", Math.ceil(result.resetMs / 1000).toString());
      return errors.tooManyRequests(c);
    }
    await next();
  };
}
