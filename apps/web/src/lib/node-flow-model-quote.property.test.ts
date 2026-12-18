import assert from "node:assert/strict";
import test from "node:test";
import { quoteImageMicroUsd, quoteVideoMicroUsd } from "@repo/shared";
import fc from "fast-check";
import { getNodeFlowImageModelDefaults } from "./node-flow-image-models";
import { imageModelQuote, videoModelQuote } from "./node-flow-model-quote";
import { clampNodeFlowVideoSettings } from "./node-flow-video-settings";

test("image picker includes every projected reference and the requested output count", () => {
  const single = getNodeFlowImageModelDefaults("nano-banana-2.1")!;
  assert.equal(imageModelQuote({ image: single, count: 1 }, 1), 74_400);
  assert.equal(imageModelQuote({ image: single, count: 1 }, 2), 76_800);
  assert.equal(imageModelQuote({ image: single, count: 4 }, 0), null);
  const image = getNodeFlowImageModelDefaults("nano-banana-3")!;
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 14 }),
      fc.constantFrom(1 as const, 2 as const, 4 as const),
      (refs, count) => {
        const expected = quoteImageMicroUsd({
          modelId: image.model,
          imageSize: image.imageSize,
          numberOfImages: count,
          referenceImageCount: refs,
        });
        assert.equal(imageModelQuote({ image, count }, refs), expected.microUsd);
      },
    ),
  );
  assert.equal(imageModelQuote({ image, count: 1 }, 15), null);
});

test("video picker includes reference video seconds and omits invalid combinations", () => {
  const clip = (duration: number) => ({
    nodeId: "clip",
    mediaType: "video" as const,
    media: { id: "video", url: "https://img.berryon.ai/clip.mp4", duration },
  });
  for (const model of ["happywan", "happywan-prime"] as const) {
    const settings = clampNodeFlowVideoSettings(model, {
      mode: "reference",
      duration: 5,
      resolution: "720p",
    });
    fc.assert(
      fc.property(fc.integer({ min: 3, max: 15 }), (duration) => {
        const expected = quoteVideoMicroUsd({
          ...settings,
          modelId: model,
          referenceVideoSeconds: [duration],
        });
        assert.equal(videoModelQuote(settings, [clip(duration)], []), expected.microUsd);
        assert.ok(expected.microUsd > quoteVideoMicroUsd({ ...settings, modelId: model }).microUsd);
      }),
    );
    assert.equal(videoModelQuote(settings, [clip(0)], []), null);
  }
  assert.equal(
    videoModelQuote(clampNodeFlowVideoSettings("veo-3.1-fast-generate-preview", {}), [clip(5)], []),
    null,
  );
  const imageRef = (index: number) => ({
    nodeId: `img-${index}`,
    mediaType: "image" as const,
    media: { id: `img-${index}`, url: `https://img.berryon.ai/${index}.png` },
  });
  for (const [modelId, duration, resolution, count] of [
    ["grok-imagine-video-1.5", 1, "480p", 2],
    ["minimax-h3", 4, "768p", 6],
  ] as const) {
    const settings = clampNodeFlowVideoSettings(modelId, {
      mode: "reference",
      duration,
      resolution,
    });
    const refs = Array.from({ length: count }, (_, index) => imageRef(index));
    assert.equal(
      videoModelQuote(settings, refs, []),
      quoteVideoMicroUsd({ ...settings, modelId, referenceImageCount: count }).microUsd,
      modelId,
    );
    assert.ok(
      videoModelQuote(settings, refs, [])! > quoteVideoMicroUsd({ ...settings, modelId }).microUsd,
      modelId,
    );
  }
});

test("self-host pickers omit prices even when the model has a known rate", async (t) => {
  const { env } = await import("@/env");
  const original = env.VITE_SELF_HOST_MODE;
  t.after(() => {
    env.VITE_SELF_HOST_MODE = original;
  });
  env.VITE_SELF_HOST_MODE = true;
  const image = getNodeFlowImageModelDefaults("nano-banana-2.1")!;
  const video = clampNodeFlowVideoSettings("happywan", {
    mode: "text",
    duration: 5,
    resolution: "720p",
  });
  assert.equal(imageModelQuote({ image, count: 1 }, 1), null);
  assert.equal(videoModelQuote(video, [], []), null);
});
