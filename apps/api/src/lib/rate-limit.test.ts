import { beforeEach, describe, expect, it, vi } from "vitest";
import { AI_GENERATION_LIMIT, checkRateLimit, resetRateLimitStore } from "./rate-limit";

describe("AI generation rate limit", () => {
  it("keeps hourly limits through the five-minute cleanup", async () => {
    vi.useFakeTimers();
    vi.resetModules();
    try {
      const limiter = await import("./rate-limit");
      for (let i = 0; i < limiter.AGENT_CHAT_LIMIT.maxRequests; i++) {
        limiter.checkRateLimit("agent:test", limiter.AGENT_CHAT_LIMIT);
      }
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
      expect(limiter.checkRateLimit("agent:test", limiter.AGENT_CHAT_LIMIT).limited).toBe(true);
      await vi.advanceTimersByTimeAsync(55 * 60 * 1000);
      expect(limiter.checkRateLimit("agent:test", limiter.AGENT_CHAT_LIMIT).limited).toBe(false);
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
