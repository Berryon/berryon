import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isMediaCdnHost,
  isMediaKey,
  mediaBucketForHost,
  mediaKeyFromUrl,
  videoCoverKey,
  videoCoverTimestamp,
} from "./media-location";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("media locations", () => {
  it("maps every Berryon media host to its bucket", () => {
    expect(mediaBucketForHost("img.berryon.ai")).toBe("berryon-images");
    expect(mediaBucketForHost("img.berryon.art")).toBe("berryon-images");
    expect(mediaBucketForHost("media.berryon.ai")).toBe("berryon-images");
    expect(mediaBucketForHost("media.berryon.art")).toBe("berryon-images");
    expect(mediaBucketForHost("example.com")).toBeNull();
  });

  it("normalizes case and trailing dots", () => {
    expect(mediaBucketForHost("IMG.Berryon.AI.")).toBe("berryon-images");
    expect(isMediaCdnHost("Media.Berryon.AI")).toBe(true);
    expect(isMediaCdnHost("img.berryon.ai.evil.test")).toBe(false);
  });

  it("builds covers next to the source key", () => {
    expect(videoCoverKey("projects/p/videos/a.mp4")).toBe("projects/p/videos/a.mp4_cover.webp");
    expect(videoCoverKey("generation-results/t/a/0")).toBe("generation-results/t/a/0_cover.webp");
  });

  it("extracts durable keys from media URLs", () => {
    expect(mediaKeyFromUrl("https://img.berryon.ai/projects/p/images/a.png")).toBe(
      "projects/p/images/a.png",
    );
    expect(mediaKeyFromUrl("https://media.berryon.art/generation-results/t/a/0")).toBe(
      "generation-results/t/a/0",
    );
    expect(mediaKeyFromUrl("https://example.com/a.png")).toBeNull();
    expect(mediaKeyFromUrl("https://img.berryon.ai/a.png?version=2")).toBeNull();
  });

  it("recognizes stored keys but not URLs or arbitrary text", () => {
    expect(isMediaKey("projects/p/images/a.png")).toBe(true);
    expect(isMediaKey("generation-results/t/a/0")).toBe(true);
    expect(isMediaKey("https://img.berryon.ai/a.png")).toBe(false);
    expect(isMediaKey("not a key")).toBe(false);
  });

  it("samples a representative frame", () => {
    expect(videoCoverTimestamp(undefined)).toBe(0.5);
    expect(videoCoverTimestamp(0)).toBe(0.5);
    expect(videoCoverTimestamp(2)).toBe(0.5);
    expect(videoCoverTimestamp(8)).toBe(0.8);
    expect(videoCoverTimestamp(30)).toBe(3);
  });

  it("extracts keys from configured self-host S3_PUBLIC_URL origins", () => {
    vi.stubEnv("S3_PUBLIC_URL", "http://localhost:8080/media");
    vi.stubEnv("S3_FORCE_PATH_STYLE", "true");
    vi.stubEnv("S3_BUCKET_NAME", "berryon-media");
    expect(isMediaCdnHost("localhost")).toBe(true);
    expect(
      mediaKeyFromUrl("http://localhost:8080/media/berryon-media/projects/p/images/a.png"),
    ).toBe("projects/p/images/a.png");
    expect(mediaKeyFromUrl("http://localhost:8080/media/projects/p/images/a.png")).toBe(
      "projects/p/images/a.png",
    );
    expect(mediaKeyFromUrl("http://localhost:8080/api/projects/123")).toBeNull();
    expect(mediaKeyFromUrl("http://localhost:8080/media")).toBeNull();
    expect(mediaKeyFromUrl("http://localhost:8080/media/")).toBeNull();
    expect(mediaKeyFromUrl("http://localhost:8080/media/berryon-media")).toBeNull();
    expect(mediaKeyFromUrl("http://localhost:8080/media/berryon-media/")).toBeNull();
  });
});
