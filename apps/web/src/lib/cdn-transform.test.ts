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
  const url = buildCdnImageUrl("https://img.berryon.ai/projects/p/images/a.png", {
    preset: "assetCard",
  });

  assert.equal(
    url,
    "https://img.berryon.ai/cdn-cgi/image/width=640,height=640,fit=crop,gravity=auto,format=auto,quality=82,metadata=none,onerror=redirect/projects/p/images/a.png",
  );
});

test("buildCdnImageUrl builds wide project-card variants from the original path", () => {
  const url = buildCdnImageUrl("https://img.berryon.ai/projects/p/images/a.jpg", {
    preset: "projectCard",
  });

  assert.equal(
    url,
    "https://img.berryon.ai/cdn-cgi/image/width=960,height=600,fit=crop,gravity=auto,format=auto,quality=82,metadata=none,onerror=redirect/projects/p/images/a.jpg",
  );
});

test("display previews scale down without cropping or changing their original source", () => {
  const original = "https://img.berryon.ai/marketing/seo/hash/transparent-layer.webp";
  const url = buildCdnImageUrl(original, { preset: "previewCard" });
  assert.equal(
    url,
    "https://img.berryon.ai/cdn-cgi/image/width=640,fit=scale-down,format=auto,quality=82,metadata=none,onerror=redirect/marketing/seo/hash/transparent-layer.webp",
  );
  assert.doesNotMatch(url, /height=|gravity=|fit=crop/);
});

test("200px display thumbnails scale down without a crop, fixed height, or source-path changes", () => {
  const original = "https://img.berryon.ai/projects/p/images/wide%20image.png?version=2&key=a%2Fb";
  assert.deepEqual(CDN_IMAGE_TRANSFORM_PRESETS.previewThumb, {
    width: 200,
    fit: "scale-down",
    quality: 82,
  });
  const transformed = buildCdnImageUrl(original, { preset: "previewThumb" });
  assert.equal(
    transformed,
    "https://img.berryon.ai/cdn-cgi/image/width=200,fit=scale-down,format=auto,quality=82,metadata=none,onerror=redirect/projects/p/images/wide%20image.png?version=2&key=a%2Fb",
  );
  assert.doesNotMatch(transformed, /height=|gravity=|fit=crop/);
});

test("every Berryon media host is transformable, including Workflow results and legacy .art URLs", () => {
  for (const host of [
    "img.berryon.ai",
    "media.berryon.ai",
    "img.berryon.art",
    "media.berryon.art",
  ]) {
    const image = `https://${host}/projects/p/images/image.png`;
    assert.equal(isTransformableCdnUrl(image), true, host);
    assert.match(buildCdnImageUrl(image, { preset: "previewThumb" }), /\/cdn-cgi\/image\//, host);
    assert.match(
      buildCdnVideoPosterUrl(`https://${host}/projects/p/videos/video.mp4`, { preset: "thumb" }),
      /\/cdn-cgi\/media\//,
      host,
    );
  }

  const external = "https://example.com/projects/p/images/image.png";
  assert.equal(isTransformableCdnUrl(external), false);
  assert.equal(buildCdnImageUrl(external, { preset: "previewThumb" }), external);
  assert.equal(buildCdnImageUrl(external, { preset: "previewThumb", enabled: false }), external);
});

test("explicit domain overrides select only that exact host without adding default domains", () => {
  const custom = "https://assets.example.test/image.png";
  assert.match(
    buildCdnImageUrl(custom, { preset: "previewThumb", cdnDomain: "assets.example.test" }),
    /^https:\/\/assets\.example\.test\/cdn-cgi\/image\//,
  );
  for (const host of ["img.berryon.ai", "media.berryon.ai", "cdn.assets.example.test"]) {
    const source = `https://${host}/image.png`;
    assert.equal(isTransformableCdnUrl(source, { cdnDomain: "assets.example.test" }), false);
    assert.equal(
      buildCdnImageUrl(source, { preset: "previewThumb", cdnDomain: "assets.example.test" }),
      source,
    );
  }
  assert.equal(
    isTransformableCdnUrl("https://media.berryon.ai/image.png", { cdnDomain: "img.berryon.ai" }),
    false,
  );
  assert.equal(
    isTransformableCdnUrl("https://img.berryon.ai/image.png", { cdnDomain: "media.berryon.ai" }),
    false,
  );
  assert.equal(
    buildCdnImageUrl(custom, {
      preset: "previewThumb",
      cdnDomain: "assets.example.test",
      enabled: false,
    }),
    custom,
  );
});

test("buildCdnVideoPosterUrl extracts a static frame through Cloudflare media transformations", () => {
  const url = buildCdnVideoPosterUrl("https://img.berryon.ai/projects/p/videos/v.mp4", {
    preset: "assetCard",
  });

  assert.equal(
    url,
    "https://img.berryon.ai/cdn-cgi/media/mode=frame,time=1s,width=640,height=640,fit=cover,format=jpg/https://img.berryon.ai/projects/p/videos/v.mp4",
  );
});

test("cdn transform helpers leave non-transformable sources unchanged", () => {
  const inputs = [
    "blob:https://berryon.ai/local",
    "data:image/png;base64,abc",
    "/assets/logo.webp",
    "not a url",
    "https://example.com/a.png",
    "https://media.berryon.ai.example.com/a.png",
    "https://other.media.berryon.ai/a.png",
    "https://img.berryon.ai/icons/vector.svg",
  ];

  for (const input of inputs) {
    assert.equal(buildCdnImageUrl(input, { preset: "assetCard" }), input);
    assert.equal(buildCdnVideoPosterUrl(input, { preset: "assetCard" }), input);
  }
});

test("buildCdnImageUrl leaves video sources unchanged", () => {
  const src = "https://img.berryon.ai/projects/p/videos/v.mp4";

  assert.equal(buildCdnImageUrl(src, { preset: "projectCard" }), src);
});

test("cdn transform helpers can be disabled explicitly", () => {
  const src = "https://img.berryon.ai/projects/p/images/a.png";

  assert.equal(buildCdnImageUrl(src, { preset: "assetCard", enabled: false }), src);
  assert.equal(buildCdnVideoPosterUrl(src, { preset: "assetCard", enabled: false }), src);
});

test("isTransformableCdnUrl only accepts configured R2 CDN HTTP URLs", () => {
  assert.equal(isTransformableCdnUrl("https://img.berryon.ai/projects/p/images/a.png"), true);
  assert.equal(isTransformableCdnUrl("https://media.berryon.ai/generation-results/t/a/0"), true);
  assert.equal(isTransformableCdnUrl("http://img.berryon.ai/projects/p/images/a.png"), true);
  assert.equal(isTransformableCdnUrl("https://example.com/projects/p/images/a.png"), false);
  assert.equal(isTransformableCdnUrl("blob:https://img.berryon.ai/a"), false);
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
    [96, 160, 200, 320, 640, 960, 1280],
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
