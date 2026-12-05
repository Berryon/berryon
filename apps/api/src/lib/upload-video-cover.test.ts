import { describe, expect, it } from "vitest";
import { buildUploadFrameUrl } from "./upload-video-cover";

process.env.R2_CDN_DOMAIN = "img.berryon.ai";
process.env.MEDIA_CDN_DOMAIN = "media.berryon.ai";

describe("upload video frame URL", () => {
  it("builds a one-time Cloudflare frame URL on the images host", () => {
    expect(buildUploadFrameUrl("https://img.berryon.ai/assets/user/videos/clip.mp4", 8)).toBe(
      "https://img.berryon.ai/cdn-cgi/media/mode=frame,time=0.8,width=960,height=960,fit=cover,format=jpg/https://img.berryon.ai/assets/user/videos/clip.mp4",
    );
  });

  it("falls back to the half-second frame without a duration", () => {
    expect(buildUploadFrameUrl("https://img.berryon.ai/a.mp4", null)).toContain("time=0.5,");
  });

  it("does not build frames for the media bucket or foreign hosts", () => {
    expect(buildUploadFrameUrl("https://media.berryon.ai/generation-results/t/a/0")).toBeNull();
    expect(buildUploadFrameUrl("https://example.com/a.mp4")).toBeNull();
  });
});
