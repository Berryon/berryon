import { describe, expect, it } from "vitest";

import {
  createResultKey,
  createRuntimeConfig,
  DEFAULT_DOWNLOAD_TIMEOUT_MS,
  DEFAULT_MAX_DOWNLOAD_BYTES,
  isResultKey,
  matchesHostAllowlist,
  parseHostAllowlist,
  validateSourceUrl,
} from "./policy.js";

describe("media processor policy", () => {
  it("normalizes host allowlists and matches exact hosts or subdomains", () => {
    const allowlist = parseHostAllowlist(" CDN.Example.com, *.assets.example.com, ,");

    expect(allowlist).toEqual(["cdn.example.com", "*.assets.example.com"]);
    expect(matchesHostAllowlist("CDN.EXAMPLE.COM.", allowlist)).toBe(true);
    expect(matchesHostAllowlist("img.assets.example.com", allowlist)).toBe(true);
    expect(matchesHostAllowlist("assets.example.com", allowlist)).toBe(false);
    expect(matchesHostAllowlist("evil.example.com", allowlist)).toBe(false);
  });

  it("accepts only HTTPS URLs on the configured host boundary", () => {
    const allowlist = ["cdn.example.com", "*.assets.example.com"];

    expect(validateSourceUrl("https://cdn.example.com/source.svg", allowlist)).toEqual(
      new URL("https://cdn.example.com/source.svg"),
    );
    expect(validateSourceUrl("https://img.assets.example.com/source.svg", allowlist)).toEqual(
      new URL("https://img.assets.example.com/source.svg"),
    );

    expect(() => validateSourceUrl("http://cdn.example.com/source.svg", allowlist)).toThrow(
      "https",
    );
    expect(() =>
      validateSourceUrl("https://user:pass@cdn.example.com/source.svg", allowlist),
    ).toThrow("forbidden authority");
    expect(() => validateSourceUrl("https://cdn.example.com:8443/source.svg", allowlist)).toThrow(
      "forbidden authority",
    );
    expect(() => validateSourceUrl("https://127.0.0.1/source.svg", ["127.0.0.1"])).toThrow(
      "literal host",
    );
    expect(() => validateSourceUrl("https://evil.example.com/source.svg", allowlist)).toThrow(
      "not allowlisted",
    );
  });

  it("creates and validates deterministic result keys", () => {
    const key = createResultKey("task_A", "attempt-1", 0);

    expect(key).toBe("generation-results/task_A/attempt-1/0");
    expect(createResultKey("task_A", "attempt-1", 0)).toBe(key);
    expect(isResultKey(key)).toBe(true);
    expect(isResultKey(`${key}_cover.webp`)).toBe(true);
    expect(isResultKey("generation-results/task_A/attempt-1/10000")).toBe(false);
    expect(isResultKey(`${key}_cover.jpg`)).toBe(false);
    expect(() => createResultKey("task/with/slash", "attempt-1", 0)).toThrow("invalid task id");
    expect(() => createResultKey("task_A", "attempt-1", 10_000)).toThrow("invalid output index");
  });

  it("bounds runtime configuration without allowing an empty source policy", () => {
    expect(
      createRuntimeConfig({
        MEDIA_SOURCE_ALLOWLIST: "cdn.example.com",
        MEDIA_MAX_DOWNLOAD_BYTES: "0",
        MEDIA_DOWNLOAD_TIMEOUT_MS: "not-a-number",
      }),
    ).toMatchObject({
      sourceHosts: ["cdn.example.com"],
      maxDownloadBytes: DEFAULT_MAX_DOWNLOAD_BYTES,
      downloadTimeoutMs: DEFAULT_DOWNLOAD_TIMEOUT_MS,
    });
    expect(() => createRuntimeConfig({ MEDIA_SOURCE_ALLOWLIST: "   " })).toThrow(
      "must not be empty",
    );
  });
});
