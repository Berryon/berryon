import assert from "node:assert/strict";
import test from "node:test";
import { IMAGE_MODELS, quoteImageMicroUsd, quoteVideoMicroUsd, VIDEO_MODELS } from "@repo/shared";
import { canvasOptionQuote } from "./canvas-generation-quote";

test("a menu row prices the requested size and unique image references, including moodboard items", () => {
  const model = IMAGE_MODELS["nano-banana-2.1"];
  const settings = { imageSize: "2K", numberOfImages: 3 } as const;
  assert.equal(canvasOptionQuote(model, settings, ["A"], ["A", "B"]), 100_800);
  assert.equal(canvasOptionQuote(model, settings, [], []), 96_000);
  assert.equal(canvasOptionQuote(model, { imageSize: "1K" }, ["A"]), 74_400);
  assert.equal(canvasOptionQuote(model, { imageSize: "1K" }, ["A", "B"]), 76_800);
});

test("projected image rows preserve compatible quality and dimensions and enforce fixed output counts", () => {
  const model = IMAGE_MODELS["gpt-image-2"];
  const settings = {
    quality: "high",
    numberOfImages: 3,
    width: 1536,
    height: 1024,
    aspectRatio: "3:2",
  } as const;
  assert.equal(
    canvasOptionQuote(model, settings, []),
    quoteImageMicroUsd({ modelId: model.id, ...settings }).microUsd,
  );
  const midjourney = IMAGE_MODELS["midjourney-v8.2"];
  assert.equal(
    canvasOptionQuote(midjourney, { numberOfImages: 1 }, []),
    quoteImageMicroUsd({ modelId: midjourney.id, numberOfImages: 4 }).microUsd,
  );
  const edit = IMAGE_MODELS["gpt-image-1.5"];
  assert.equal(
    canvasOptionQuote(edit, settings, ["reference"]),
    quoteImageMicroUsd({ modelId: edit.id, ...settings, referenceImageCount: 1 }).microUsd,
  );
});

test("an invalid reference set has no menu price, and long images omit moodboard references", () => {
  const gpt = IMAGE_MODELS["gpt-image-2.6-flare"];
  const refs = Array.from({ length: 15 }, (_, index) => String(index));
  assert.equal(canvasOptionQuote(gpt, {}, refs), null);
  assert.ok(canvasOptionQuote(gpt, {}, refs.slice(0, 14)));
  const model = IMAGE_MODELS["kling-v4-long-image"];
  const params = { longImageSkill: "webpage", imageSize: "2K" } as const;
  assert.equal(canvasOptionQuote(model, params, ["A", "B", "C"]), null);
  assert.equal(
    canvasOptionQuote(model, params, ["A", "B"], ["C"]),
    quoteImageMicroUsd({
      modelId: model.id,
      imageSize: "2K",
      referenceImageCount: 2,
      longImage: { skill: "webpage" },
    }).microUsd,
  );
});

test("video option pricing follows the duration and resolution that will be sent", () => {
  const model = VIDEO_MODELS.happywan;
  const quote = canvasOptionQuote(model, { videoDuration: 11, videoResolution: "1080p" }, []);
  assert.equal(
    quote,
    quoteVideoMicroUsd({ modelId: model.id, duration: 11, resolution: "1080p" }).microUsd,
  );
  assert.notEqual(
    quote,
    canvasOptionQuote(model, { videoDuration: 11, videoResolution: "720p" }, []),
  );
  assert.notEqual(
    quote,
    canvasOptionQuote(model, { videoDuration: 5, videoResolution: "1080p" }, []),
  );
});

test("projecting a menu after changing settings covers every registered model", () => {
  for (const model of Object.values({ ...IMAGE_MODELS, ...VIDEO_MODELS })) {
    const price = canvasOptionQuote(
      model,
      {
        imageSize: "2K",
        numberOfImages: 3,
        quality: "high",
        videoDuration: 11,
        videoResolution: "1080p",
      },
      [],
    );
    assert.ok(price !== null && Number.isSafeInteger(price) && price > 0, model.id);
  }
});
