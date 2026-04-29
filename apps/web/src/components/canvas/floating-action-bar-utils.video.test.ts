import assert from "node:assert/strict";
import test from "node:test";
import { getVideoModelConfig } from "@repo/shared";
import { clampVideoParamsForModel } from "./floating-action-bar-utils";

test("clampVideoParamsForModel: preserves supported Happy Horse resolution", () => {
  const happyHorse = getVideoModelConfig("happy-horse");
  const clamped = clampVideoParamsForModel(happyHorse, {
    videoAspectRatio: "4:3",
    videoDuration: 15,
    videoResolution: "720p",
  });
  assert.equal(clamped.videoAspectRatio, "4:3");
  assert.equal(clamped.videoDuration, 15);
  assert.equal(clamped.videoResolution, "720p");
});

test("clampVideoParamsForModel: model without supportedResolutions omits resolution", () => {
  const kling = getVideoModelConfig("kling-v3-pro");
  const clamped = clampVideoParamsForModel(kling, {
    videoAspectRatio: "4:3",
    videoDuration: 5,
    videoResolution: "1080p",
  });
  assert.equal(clamped.videoAspectRatio, kling.supportedAspectRatios[0]);
  assert.equal(clamped.videoDuration, 5);
  assert.equal(clamped.videoResolution, undefined);
});
