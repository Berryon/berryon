import { describe, expect, it } from "vitest";
import { normalizeGenerationTaskResults } from "./generation-task-result-compat";

process.env.R2_CDN_DOMAIN = "img.berryon.ai";

describe("generation task result compatibility", () => {
  it("resolves durable keys into absolute URLs at the API boundary", () => {
    const results = normalizeGenerationTaskResults([
      {
        mediaId: "11111111-1111-4111-8111-111111111111",
        url: "https://legacy.example/ignored.mp4",
        mediaType: "video",
        width: 1280,
        height: 720,
        key: "generation-results/t/a/0",
        coverKey: "generation-results/t/a/0_cover.webp",
      } as never,
    ]);
    expect(results?.[0]?.url).toBe("https://img.berryon.ai/generation-results/t/a/0");
    expect(results?.[0]?.coverUrl).toBe(
      "https://img.berryon.ai/generation-results/t/a/0_cover.webp",
    );
  });

  it("keeps legacy absolute URLs and gives images their own cover", () => {
    const results = normalizeGenerationTaskResults([
      {
        mediaId: "22222222-2222-4222-8222-222222222222",
        url: "https://media.berryon.ai/legacy/image.png",
        mediaType: "image",
      } as never,
    ]);
    expect(results?.[0]?.url).toBe("https://media.berryon.ai/legacy/image.png");
    expect(results?.[0]?.coverUrl).toBe("https://media.berryon.ai/legacy/image.png");
  });
});
