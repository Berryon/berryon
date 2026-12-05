import assert from "node:assert/strict";
import test from "node:test";
import {
  createGenerationParamsFromMarketingIntent,
  parseMarketingLaunchIntent,
} from "./marketing-launch-intent";

function encodeIntent(value: unknown) {
  return encodeURIComponent(JSON.stringify(value));
}

test("parses valid marketing launch intent", () => {
  const intent = parseMarketingLaunchIntent(
    encodeIntent({
      source: "marketing",
      toolSlug: "ai-product-photo-editor",
      prompt: "Create a product photo.",
      modelId: "gpt-image-2",
      params: { aspectRatio: "4:5", outputs: 4 },
    }),
  );

  assert.equal(intent?.toolSlug, "ai-product-photo-editor");
  assert.equal(intent?.prompt, "Create a product photo.");
  assert.equal(intent?.modelId, "gpt-image-2");
});

test("rejects invalid encoded intent", () => {
  assert.equal(parseMarketingLaunchIntent("%7Bnot-json"), null);
});

test("rejects file-like payloads", () => {
  const intent = parseMarketingLaunchIntent(
    encodeIntent({
      source: "marketing",
      prompt: "Unsafe",
      file: { name: "image.png" },
    }),
  );

  assert.equal(intent, null);
});

test("preserves tool mode and maps model params into generation params", () => {
  const intent = parseMarketingLaunchIntent(
    encodeIntent({
      source: "marketing",
      toolSlug: "ai-video-generator",
      prompt: "Create a motion test.",
      modelId: "seedance-2.0",
      requiresUpload: true,
      params: { aspectRatio: "16:9", duration: 5, resolution: "720p" },
    }),
  );
  assert.equal(intent?.toolSlug, "ai-video-generator");
  assert.equal(intent?.requiresUpload, true);

  const params = createGenerationParamsFromMarketingIntent(intent);
  assert.equal(params.mediaMode, "video");
  assert.equal(params.currentVideoModel.id, "seedance-2.0");
  assert.equal(params.videoAspectRatio, "16:9");
  assert.equal(params.videoDuration, 5);
  assert.equal(params.videoResolution, "720p");
});

test("Nano Banana 2.1 example launch preserves 2K without changing existing image defaults", () => {
  const preset = createGenerationParamsFromMarketingIntent({
    source: "marketing",
    modelId: "nano-banana-2.1",
    params: { aspectRatio: "3:4", imageSize: "2K", outputs: 4 },
  });
  assert.equal(preset.currentModel.id, "nano-banana-2.1");
  assert.equal(preset.aspectRatio, "3:4");
  assert.equal(preset.imageSize, "2K");
  assert.equal(preset.numberOfImages, 1);
  const existing = createGenerationParamsFromMarketingIntent({
    source: "marketing",
    modelId: "nano-banana-2",
  });
  assert.equal(existing.currentModel.id, "nano-banana-2");
  assert.equal(existing.imageSize, "0.5K");
  assert.equal(
    createGenerationParamsFromMarketingIntent({ source: "marketing", modelId: "gpt-image-2" })
      .imageSize,
    "1K",
  );
});
