import assert from "node:assert/strict";
import test from "node:test";
import { VIDEO_ASPECT_RATIOS } from "@/stores/ai-store-constants";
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

test("clampVideoParamsForModel: Seedance 2.0 Fast falls back from 1080p to 720p", () => {
  const seedanceFast = getVideoModelConfig("seedance-2.0-fast" as never);
  const clamped = clampVideoParamsForModel(seedanceFast, {
    videoAspectRatio: "21:9" as never,
    videoDuration: 15,
    videoResolution: "1080p",
  });

  assert.equal(clamped.videoAspectRatio, "21:9");
  assert.equal(clamped.videoDuration, 15);
  assert.equal(clamped.videoResolution, "720p");
});

test("video aspect ratio options expose intelligent and ultrawide choices", () => {
  assert.ok(VIDEO_ASPECT_RATIOS.some((option) => option.value === "auto"));
  assert.ok(VIDEO_ASPECT_RATIOS.some((option) => option.value === "21:9"));
});
