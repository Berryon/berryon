import { beforeEach, describe, expect, it } from "vitest";
import { AI_GENERATION_LIMIT, checkRateLimit, resetRateLimitStore } from "./rate-limit";

describe("AI generation rate limit", () => {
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
