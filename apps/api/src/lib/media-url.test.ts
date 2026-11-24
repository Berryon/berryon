import { afterEach, describe, expect, it } from "vitest";
import { mediaCdnUrl } from "./media-url";

const original = process.env.R2_CDN_DOMAIN;

afterEach(() => {
  if (original === undefined) delete process.env.R2_CDN_DOMAIN;
  else process.env.R2_CDN_DOMAIN = original;
});

describe("media CDN URL", () => {
  it("builds from the configured domain", () => {
    process.env.R2_CDN_DOMAIN = "cdn.berryon.ai";
    expect(mediaCdnUrl("projects/p/images/a.png")).toBe(
      "https://cdn.berryon.ai/projects/p/images/a.png",
    );
  });

  it("falls back to the canonical media host", () => {
    delete process.env.R2_CDN_DOMAIN;
    expect(mediaCdnUrl("generation-results/t/a/0")).toBe(
      "https://cdn.berryon.ai/generation-results/t/a/0",
    );
  });
});
