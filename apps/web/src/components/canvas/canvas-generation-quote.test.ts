import assert from "node:assert/strict";
import test from "node:test";
import {
  IMAGE_MODEL_LIST,
  IMAGE_MODELS,
  quoteImageMicroUsd,
  quoteVideoMicroUsd,
  VIDEO_MODEL_LIST,
  VIDEO_MODELS,
} from "@repo/shared";
import {
  canvasVideoInputs,
  clampVideoParamsForModel,
  getAllowedVideoInputModes,
  getVideoInputReferenceLimit,
} from "@/lib/generation-params";
import { canvasOptionQuote } from "./canvas-generation-quote";

test("a menu row prices the requested size and unique image references, including moodboard items", () => {
  const model = IMAGE_MODELS["nano-banana-2.1"];
  const settings = { imageSize: "2K", numberOfImages: 3 } as const;
  assert.equal(canvasOptionQuote(model, settings, ["A"], ["A", "B"]), 100_800);
  assert.equal(canvasOptionQuote(model, settings, [], []), 96_000);
  assert.equal(canvasOptionQuote(model, { imageSize: "1K" }, ["A"]), 74_400);
  assert.equal(canvasOptionQuote(model, { imageSize: "1K" }, ["A", "B"]), 76_800);
});

test("canvas quotes apply reference allowances after deduplicating moodboard inputs", () => {
  const settings = { imageSize: "2K", numberOfImages: 1 } as const;
  const refs = ["photo"];
  const moodboard = ["photo", "style"];
  assert.equal(canvasOptionQuote(IMAGE_MODELS["seedream-5-pro"], settings, refs), 108_000);
  for (const [id, expected] of [
    ["seedream-5-pro", 111_600],
    ["seedream-5.5", 57_360],
    ["flux-2-pro", 292_500],
    ["kling-v4-image", 75_430],
  ] as const) {
    assert.equal(canvasOptionQuote(IMAGE_MODELS[id], settings, refs, moodboard), expected, id);
  }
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

test("projecting a menu after changing settings covers every offered model", () => {
  for (const model of [...IMAGE_MODEL_LIST, ...VIDEO_MODEL_LIST]) {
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

test("Muse design canvas exposes text, first-frame and 20 image references at the same output rate", () => {
  const model = VIDEO_MODELS["muse-video-2"];
  assert.deepEqual(getAllowedVideoInputModes(model), ["first-frame", "reference"]);
  const settings = clampVideoParamsForModel(model, {
    videoDuration: 30,
    videoResolution: "1080p",
    videoInputMode: "start-end",
    videoAspectRatio: "21:9",
  });
  assert.deepEqual(settings, {
    videoDuration: 30,
    videoResolution: "720p",
    videoInputMode: "first-frame",
    videoAspectRatio: "21:9",
  });
  const images = Array.from({ length: 20 }, (_, i) => `https://img.berryon.ai/${i}.png`);
  assert.equal(getVideoInputReferenceLimit(model, "reference"), 20);
  assert.equal(getVideoInputReferenceLimit(model, "first-frame"), 1);
  for (const mode of getAllowedVideoInputModes(model)) {
    for (const refs of [[], images.slice(0, getVideoInputReferenceLimit(model, mode))]) {
      const input = canvasVideoInputs(mode, refs);
      if (!refs.length) assert.deepEqual(input, {});
      else if (mode === "reference")
        assert.deepEqual(input, { videoInputMode: mode, referenceImages: refs });
      else assert.deepEqual(input, { videoInputMode: mode, startImage: refs[0] });
      assert.equal(
        canvasOptionQuote(model, { ...settings, videoInputMode: mode }, refs),
        30 * 18_000,
      );
    }
  }
  assert.equal(canvasOptionQuote(model, { videoDuration: 4 }, []), 4 * 18_000);
});

test("video option pricing includes reference image surcharges matching submission limits", () => {
  const grok = VIDEO_MODELS["grok-imagine-video-1.5"];
  const refs = Array.from({ length: 9 }, (_, i) => `https://img.berryon.ai/${i}.png`);
  assert.equal(
    canvasOptionQuote(
      grok,
      { videoDuration: 1, videoResolution: "480p", videoInputMode: "reference" },
      refs,
    ),
    quoteVideoMicroUsd({
      modelId: grok.id,
      duration: 1,
      resolution: "480p",
      referenceImageCount: 9,
    }).microUsd,
  );
  const minimax = VIDEO_MODELS["minimax-h3"];
  assert.equal(
    canvasOptionQuote(
      minimax,
      { videoDuration: 4, videoResolution: "768p", videoInputMode: "reference" },
      refs.slice(0, 6),
    ),
    quoteVideoMicroUsd({
      modelId: minimax.id,
      duration: 4,
      resolution: "768p",
      referenceImageCount: 6,
    }).microUsd,
  );
});
