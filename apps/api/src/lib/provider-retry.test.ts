import { describe, expect, it } from "vitest";
import {
  getProviderRetryDelayMs,
  isProviderRateLimitError,
  isRetryableProviderError,
  parseRetryAfterMs,
} from "./provider-retry";

describe("provider retry helpers", () => {
  it("parses Retry-After seconds and provider retry text", () => {
    expect(parseRetryAfterMs("2")).toBe(2_000);
    expect(parseRetryAfterMs(null, "Please try again in 1.2 seconds.")).toBe(1_200);
    expect(parseRetryAfterMs(null, "请在 1.2 秒后再试")).toBe(1_200);
  });

  it("classifies provider rate-limit and transient errors", () => {
    const rateLimit = Object.assign(new Error("HTTP 429 rate limit"), { status: 429 });
    expect(isProviderRateLimitError(rateLimit)).toBe(true);
    expect(isRetryableProviderError(rateLimit)).toBe(true);
    expect(isRetryableProviderError(new Error("network socket reset"))).toBe(true);
    expect(isRetryableProviderError(new Error("content policy violation"))).toBe(false);
  });

  it("backs off by attempt and never retries faster than the provider asks", () => {
    expect(
      getProviderRetryDelayMs(Object.assign(new Error("429"), { retryAfterMs: 1_200 }), 1),
    ).toBe(30_000);
    expect(
      getProviderRetryDelayMs(Object.assign(new Error("429"), { retryAfterMs: 400_000 }), 1),
    ).toBe(400_000);
    expect(getProviderRetryDelayMs(new Error("429"), 1)).toBe(30_000);
    expect(getProviderRetryDelayMs(new Error("429"), 2)).toBe(120_000);
    expect(getProviderRetryDelayMs(new Error("429"), 3)).toBe(300_000);
  });
});
