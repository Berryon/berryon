import assert from "node:assert/strict";
import test from "node:test";
import type { VideoModel } from "@repo/shared";
import {
  findVideoPresetIdForRequest,
  resolveMarketingVideoSubmissionError,
  resolveVideoPresetSelection,
} from "./MarketingVideoGenerator";
import { modelGeneratorCopy } from "./marketing-model-generator-copy";

test("derives initial selection from the first preset and its supported settings", () => {
  const fallbackPreview = { alt: "First", poster: "/first.jpg", src: "/first.mp4" };
  const preset = {
    aspectRatio: "9:16" as const,
    duration: 8,
    id: "fast-vertical",
    modelId: "veo-3.1-fast-generate-preview" as VideoModel,
    preview: { alt: "Fast vertical", poster: "/fast.jpg", src: "/fast.mp4" },
    prompt: "A vertical test clip",
    title: "Fast vertical",
  };

  const selection = resolveVideoPresetSelection(preset, "veo-3.1-generate-preview", [
    "veo-3.1-generate-preview",
    "veo-3.1-fast-generate-preview",
  ]);

  assert.equal(selection.model, "veo-3.1-fast-generate-preview");
  assert.equal(selection.duration, 8);
  assert.equal(selection.aspectRatio, "9:16");
  assert.notDeepEqual(selection.preview, fallbackPreview);
  assert.deepEqual(selection.preview, preset.preview);
});

test("matches a hydrated request to its preset and clears unmatched requests", () => {
  const preset = {
    aspectRatio: "9:16" as const,
    duration: 8,
    id: "fast-vertical",
    modelId: "veo-3.1-fast-generate-preview" as VideoModel,
    preview: { alt: "Fast vertical", poster: "/fast.jpg", src: "/fast.mp4" },
    prompt: "A vertical test clip",
    title: "Fast vertical",
  };
  const request = {
    aspectRatio: "9:16" as const,
    duration: 8,
    model: "veo-3.1-fast-generate-preview" as VideoModel,
    prompt: preset.prompt,
    resolution: undefined,
  };

  assert.equal(findVideoPresetIdForRequest([preset], request), preset.id);
  assert.equal(
    findVideoPresetIdForRequest([preset], { ...request, prompt: "A different clip" }),
    "",
  );
});

test("keeps a paid-plan rejection distinct from an insufficient-credit rejection", () => {
  const copy = modelGeneratorCopy.en.video;
  const subscription = resolveMarketingVideoSubmissionError({
    code: "SUBSCRIPTION_REQUIRED",
    copy,
    definitive: true,
  });
  const credits = resolveMarketingVideoSubmissionError({
    code: "INSUFFICIENT_CREDITS",
    copy,
    definitive: true,
  });

  assert.equal(subscription.paywall, "subscription");
  assert.equal(subscription.message, copy.subscriptionRequired);
  assert.equal(credits.paywall, "credits");
  assert.equal(credits.message, copy.paywall);
  assert.notEqual(subscription.message, credits.message);
});
