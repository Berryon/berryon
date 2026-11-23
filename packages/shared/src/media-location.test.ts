import { describe, expect, it } from "vitest";
import {
  isMediaCdnHost,
  mediaBucketForHost,
  videoCoverKey,
  videoCoverTimestamp,
} from "./media-location";

describe("media locations", () => {
  it("maps every Berryon media host to its bucket", () => {
    expect(mediaBucketForHost("img.berryon.ai")).toBe("berryon-images");
    expect(mediaBucketForHost("img.berryon.art")).toBe("berryon-images");
    expect(mediaBucketForHost("media.berryon.ai")).toBe("berryon-medias");
    expect(mediaBucketForHost("media.berryon.art")).toBe("berryon-medias");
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

  it("samples a representative frame", () => {
    expect(videoCoverTimestamp(undefined)).toBe(0.5);
    expect(videoCoverTimestamp(0)).toBe(0.5);
    expect(videoCoverTimestamp(2)).toBe(0.5);
    expect(videoCoverTimestamp(8)).toBe(0.8);
    expect(videoCoverTimestamp(30)).toBe(3);
  });
});
