import { afterEach, describe, expect, it } from "vitest";
import { mediaCdnUrl } from "./media-url";

const originalDomain = process.env.R2_CDN_DOMAIN;
const originalS3PublicUrl = process.env.S3_PUBLIC_URL;
const originalS3ForcePathStyle = process.env.S3_FORCE_PATH_STYLE;
const originalS3Bucket = process.env.S3_BUCKET_NAME;

afterEach(() => {
  if (originalDomain === undefined) delete process.env.R2_CDN_DOMAIN;
  else process.env.R2_CDN_DOMAIN = originalDomain;
  if (originalS3PublicUrl === undefined) delete process.env.S3_PUBLIC_URL;
  else process.env.S3_PUBLIC_URL = originalS3PublicUrl;
  if (originalS3ForcePathStyle === undefined) delete process.env.S3_FORCE_PATH_STYLE;
  else process.env.S3_FORCE_PATH_STYLE = originalS3ForcePathStyle;
  if (originalS3Bucket === undefined) delete process.env.S3_BUCKET_NAME;
  else process.env.S3_BUCKET_NAME = originalS3Bucket;
});

describe("media CDN URL", () => {
  it("builds from the configured domain", () => {
    delete process.env.S3_PUBLIC_URL;
    process.env.R2_CDN_DOMAIN = "cdn.berryon.ai";
    expect(mediaCdnUrl("projects/p/images/a.png")).toBe(
      "https://cdn.berryon.ai/projects/p/images/a.png",
    );
  });

  it("falls back to the canonical media host", () => {
    delete process.env.S3_PUBLIC_URL;
    delete process.env.R2_CDN_DOMAIN;
    expect(mediaCdnUrl("generation-results/t/a/0")).toBe(
      "https://cdn.berryon.ai/generation-results/t/a/0",
    );
  });

  it("supports S3_PUBLIC_URL with path-style and virtual-hosted modes", () => {
    process.env.S3_PUBLIC_URL = "http://localhost:8080/media/";
    process.env.S3_BUCKET_NAME = "berryon-media";
    process.env.S3_FORCE_PATH_STYLE = "true";
    expect(mediaCdnUrl("projects/p/images/a.png")).toBe(
      "http://localhost:8080/media/berryon-media/projects/p/images/a.png",
    );

    process.env.S3_FORCE_PATH_STYLE = "false";
    expect(mediaCdnUrl("projects/p/images/a.png")).toBe(
      "http://localhost:8080/media/projects/p/images/a.png",
    );
  });
});
