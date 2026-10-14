import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCdnImageUrl,
  buildCdnVideoPosterUrl,
  CDN_IMAGE_TRANSFORM_PRESETS,
  CDN_VIDEO_POSTER_PRESETS,
  isTransformableCdnUrl,
} from "./cdn-transform";

test("buildCdnImageUrl builds same-zone Cloudflare image transformation URLs", () => {
  const url = buildCdnImageUrl("https://img.berryon.art/projects/p/images/a.png", {
    preset: "assetCard",
  });

  assert.equal(
    url,
    "https://img.berryon.art/cdn-cgi/image/width=640,height=640,fit=crop,gravity=auto,format=auto,quality=82,metadata=none,onerror=redirect/projects/p/images/a.png",
  );
});

test("buildCdnImageUrl builds wide project-card variants from the original path", () => {
  const url = buildCdnImageUrl("https://img.berryon.art/projects/p/images/a.jpg", {
    preset: "projectCard",
  });

  assert.equal(
    url,
    "https://img.berryon.art/cdn-cgi/image/width=960,height=600,fit=crop,gravity=auto,format=auto,quality=82,metadata=none,onerror=redirect/projects/p/images/a.jpg",
  );
});

test("display previews scale down without cropping or changing their original source", () => {
  const original = "https://img.berryon.art/marketing/seo/hash/transparent-layer.webp";
  const url = buildCdnImageUrl(original, { preset: "previewCard" });
  assert.equal(
    url,
    "https://img.berryon.art/cdn-cgi/image/width=640,fit=scale-down,format=auto,quality=82,metadata=none,onerror=redirect/marketing/seo/hash/transparent-layer.webp",
  );
  assert.doesNotMatch(url, /height=|gravity=|fit=crop/);
});

test("buildCdnVideoPosterUrl extracts a static frame through Cloudflare media transformations", () => {
  const url = buildCdnVideoPosterUrl("https://img.berryon.art/projects/p/videos/v.mp4", {
    preset: "assetCard",
  });

  assert.equal(
    url,
    "https://img.berryon.art/cdn-cgi/media/mode=frame,time=1s,width=640,height=640,fit=cover,format=jpg/https://img.berryon.art/projects/p/videos/v.mp4",
  );
});

test("cdn transform helpers leave non-transformable sources unchanged", () => {
  const inputs = [
    "blob:https://berryon.art/local",
    "data:image/png;base64,abc",
    "/assets/logo.png",
    "not a url",
    "https://example.com/a.png",
    "https://img.berryon.art/icons/vector.svg",
  ];

  for (const input of inputs) {
    assert.equal(buildCdnImageUrl(input, { preset: "assetCard" }), input);
    assert.equal(buildCdnVideoPosterUrl(input, { preset: "assetCard" }), input);
  }
});

test("buildCdnImageUrl leaves video sources unchanged", () => {
  const src = "https://img.berryon.art/projects/p/videos/v.mp4";

  assert.equal(buildCdnImageUrl(src, { preset: "projectCard" }), src);
});

test("cdn transform helpers can be disabled explicitly", () => {
  const src = "https://img.berryon.art/projects/p/images/a.png";

  assert.equal(buildCdnImageUrl(src, { preset: "assetCard", enabled: false }), src);
  assert.equal(buildCdnVideoPosterUrl(src, { preset: "assetCard", enabled: false }), src);
});

test("isTransformableCdnUrl only accepts configured R2 CDN HTTP URLs", () => {
  assert.equal(isTransformableCdnUrl("https://img.berryon.art/projects/p/images/a.png"), true);
  assert.equal(isTransformableCdnUrl("http://img.berryon.art/projects/p/images/a.png"), true);
  assert.equal(isTransformableCdnUrl("https://example.com/projects/p/images/a.png"), false);
  assert.equal(isTransformableCdnUrl("blob:https://img.berryon.art/a"), false);
});

test("cdn transform presets keep output dimensions finite", () => {
  const imagePresets = Object.values(CDN_IMAGE_TRANSFORM_PRESETS) as Array<{
    width: number;
    height?: number;
  }>;
  const videoPresets = Object.values(CDN_VIDEO_POSTER_PRESETS) as Array<{
    width: number;
    height: number;
  }>;

  const imageWidths = new Set(imagePresets.map((preset) => preset.width));
  const imageHeights = new Set(imagePresets.map((preset) => preset.height ?? 0));
  const posterWidths = new Set(videoPresets.map((preset) => preset.width));
  const posterHeights = new Set(videoPresets.map((preset) => preset.height));

  assert.deepEqual(
    [...imageWidths].sort((a, b) => a - b),
    [96, 160, 320, 640, 960, 1280],
  );
  assert.deepEqual(
    [...imageHeights].sort((a, b) => a - b),
    [0, 96, 160, 320, 600, 640],
  );
  assert.deepEqual(
    [...posterWidths].sort((a, b) => a - b),
    [96, 160, 320, 640],
  );
  assert.deepEqual(
    [...posterHeights].sort((a, b) => a - b),
    [96, 160, 320, 640],
  );
});
