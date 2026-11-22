import { describe, expect, it } from "vitest";
import { videoCoverTarget, videoCoverTimestamp } from "./media-cover";

process.env.R2_CDN_DOMAIN = "img.berryon.ai";
process.env.MEDIA_CDN_DOMAIN = "media.berryon.ai";

describe("video cover targets", () => {
  it("maps image-host videos to the images bucket", () => {
    expect(videoCoverTarget("https://img.berryon.ai/projects/p/videos/a.mp4")).toEqual({
      host: "img.berryon.ai",
      bucket: "berryon-images",
      key: "projects/p/videos/a.mp4",
      coverKey: "projects/p/videos/a.mp4_cover.webp",
      coverUrl: "https://img.berryon.ai/projects/p/videos/a.mp4_cover.webp",
    });
  });

  it("maps workflow results on the media host to the media bucket", () => {
    expect(videoCoverTarget("https://media.berryon.ai/generation-results/t/a/0")).toEqual({
      host: "media.berryon.ai",
      bucket: "berryon-medias",
      key: "generation-results/t/a/0",
      coverKey: "generation-results/t/a/0_cover.webp",
      coverUrl: "https://media.berryon.ai/generation-results/t/a/0_cover.webp",
    });
  });

  it("keeps legacy .art hosts readable on the same buckets", () => {
    expect(videoCoverTarget("https://img.berryon.art/projects/p/videos/a.mp4")?.bucket).toBe(
      "berryon-images",
    );
    expect(videoCoverTarget("https://media.berryon.art/generation-results/t/a/0")?.bucket).toBe(
      "berryon-medias",
    );
  });

  it("decodes percent-encoded keys for S3 and re-encodes the public URL", () => {
    const target = videoCoverTarget("https://img.berryon.ai/projects/p/videos/a%20b.mp4");
    expect(target?.key).toBe("projects/p/videos/a b.mp4");
    expect(target?.coverUrl).toBe("https://img.berryon.ai/projects/p/videos/a%20b.mp4_cover.webp");
  });

  it("rejects foreign or non-http sources", () => {
    for (const url of [
      "https://example.com/a.mp4",
      "blob:https://img.berryon.ai/a",
      "data:video/mp4;base64,abc",
      "not a url",
    ]) {
      expect(videoCoverTarget(url), url).toBeNull();
    }
  });
});

describe("video cover timestamps", () => {
  it("skips intros and stays inside short clips", () => {
    expect(videoCoverTimestamp(undefined)).toBe(0.5);
    expect(videoCoverTimestamp(0)).toBe(0.5);
    expect(videoCoverTimestamp(2)).toBe(0.5);
    expect(videoCoverTimestamp(8)).toBe(0.8);
    expect(videoCoverTimestamp(30)).toBe(3);
  });
});
