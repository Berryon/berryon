import assert from "node:assert/strict";
import test from "node:test";
import type { VideoModel } from "@repo/shared";
import {
  findVideoPresetIdForRequest,
  resolveVideoPresetSelection,
} from "./MarketingVideoGenerator";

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
