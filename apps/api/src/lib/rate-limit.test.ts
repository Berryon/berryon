import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ipRateLimit } from "../middleware/rate-limit";
import { AI_GENERATION_LIMIT, checkRateLimit, resetRateLimitStore } from "./rate-limit";

describe("AI generation rate limit", () => {
  it("keeps hourly limits through the five-minute cleanup", async () => {
    vi.useFakeTimers();
    vi.resetModules();
    try {
      const limiter = await import("./rate-limit");
      for (let i = 0; i < limiter.CHECKOUT_LIMIT.maxRequests; i++) {
        limiter.checkRateLimit("checkout:test", limiter.CHECKOUT_LIMIT);
      }
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
      expect(limiter.checkRateLimit("checkout:test", limiter.CHECKOUT_LIMIT).limited).toBe(true);
      await vi.advanceTimersByTimeAsync(55 * 60 * 1000);
      expect(limiter.checkRateLimit("checkout:test", limiter.CHECKOUT_LIMIT).limited).toBe(false);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });
  beforeEach(() => {
    resetRateLimitStore();
  });

  it("is a burst guard rather than a restrictive hourly cap", () => {
    expect(AI_GENERATION_LIMIT.windowMs).toBe(60 * 1000);
    expect(AI_GENERATION_LIMIT.maxRequests).toBe(12);
  });

  it("allows normal bursts but blocks runaway request loops", () => {
    const key = "ai-gen:test-user";

    for (let i = 0; i < AI_GENERATION_LIMIT.maxRequests; i++) {
      expect(checkRateLimit(key, AI_GENERATION_LIMIT).limited).toBe(false);
    }

    expect(checkRateLimit(key, AI_GENERATION_LIMIT).limited).toBe(true);
  });
});

it("bounds review polling separately from ordinary requests behind the same NAT", async () => {
  resetRateLimitStore();
  const app = new Hono()
    .use("*", ipRateLimit("global", { windowMs: 60_000, maxRequests: 2 }))
    .post("/api/project-review/sync", (c) => c.text("sync"))
    .post("/api/projects/list", (c) => c.text("projects"));
  for (let i = 0; i < 1_200; i++) {
    expect((await app.request("/api/project-review/sync", { method: "POST" })).status).toBe(200);
  }
  const throttled = await app.request("/api/project-review/sync", { method: "POST" });
  expect(throttled.status).toBe(429);
  expect(throttled.headers.get("Retry-After")).not.toBeNull();
  expect((await app.request("/api/projects/list", { method: "POST" })).status).toBe(200);
  expect((await app.request("/api/projects/list", { method: "POST" })).status).toBe(200);
  expect((await app.request("/api/projects/list", { method: "POST" })).status).toBe(429);
});
