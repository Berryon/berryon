import assert from "node:assert/strict";
import test from "node:test";
import { marketingVideoGenerateSchema } from "@repo/shared";
import {
  buildMagi2MarketingRequest,
  type Magi2GeneratorState,
  magi2GeneratorCredits,
  magi2SubmitBlock,
} from "./magi-2-generator";

const ready: Magi2GeneratorState = {
  prompt: "A paper boat in the rain",
  mode: "text",
  duration: 5,
  aspectRatio: "16:9",
  generateAudio: true,
  firstFrameUrl: null,
  lastFrameUrl: null,
  images: [],
  videos: [],
  audios: [],
  uploading: false,
};

test("MAGI-2 quote ignores the audio toggle and a 5 second clip is 54 credits", () => {
  assert.equal(magi2GeneratorCredits(5), 54);
  assert.equal(magi2GeneratorCredits(30), 320);
  const silent = buildMagi2MarketingRequest({ ...ready, generateAudio: false, duration: 5 });
  const spoken = buildMagi2MarketingRequest(ready);
  assert.equal(silent.generateAudio, false);
  assert.equal(spoken.generateAudio, true);
  assert.equal(silent.duration, spoken.duration);
});

test("submit stays disabled until the mode has its required inputs", () => {
  assert.equal(magi2SubmitBlock({ ...ready, prompt: "  " }), "prompt");
  assert.equal(magi2SubmitBlock({ ...ready, mode: "image" }), "first-frame");
  assert.equal(
    magi2SubmitBlock({ ...ready, mode: "image", firstFrameUrl: "https://img.example/a.png" }),
    null,
  );
  assert.equal(magi2SubmitBlock({ ...ready, mode: "reference" }), "reference");
  assert.equal(
    magi2SubmitBlock({
      ...ready,
      mode: "image",
      aspectRatio: "21:9",
      firstFrameUrl: "https://img.example/a.png",
    }),
    "aspect",
  );
  assert.equal(magi2SubmitBlock(ready), null);
});

test("the marketing body is a real magi-2 request and rejects edit fields", () => {
  const image = buildMagi2MarketingRequest({
    ...ready,
    mode: "image",
    aspectRatio: "auto",
    firstFrameUrl: "https://img.example/start.png",
    lastFrameUrl: "https://img.example/end.png",
  });
  assert.equal(marketingVideoGenerateSchema.safeParse(image).success, true);
  assert.equal(image.model, "magi-2");
  assert.equal("videoUrl" in image, false);
  assert.equal("extend" in image, false);
  const reference = buildMagi2MarketingRequest({
    ...ready,
    mode: "reference",
    aspectRatio: "21:9",
    images: ["https://img.example/a.png"],
    videos: [{ url: "https://img.example/a.mp4", seconds: 8 }],
    audios: [{ url: "https://img.example/a.mp3", seconds: 10 }],
  });
  assert.equal("videoInputMode" in reference && reference.videoInputMode, "reference");
  assert.equal(marketingVideoGenerateSchema.safeParse(reference).success, true);
  assert.equal(
    marketingVideoGenerateSchema.safeParse({ ...reference, extend: true }).success,
    false,
  );
});
