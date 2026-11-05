import assert from "node:assert/strict";
import test from "node:test";
import { marketingVideoGenerateSchema, type VideoModel } from "@repo/shared";
import {
  findVideoPresetIdForRequest,
  resolveMarketingVideoSubmissionError,
  resolveVideoPresetSelection,
} from "./MarketingVideoGenerator";
import { modelGeneratorCopy } from "./marketing-model-generator-copy";
import {
  buildMarketingVideoRequestBody,
  isReferenceUploadReady,
  resolveVideoReferenceSlotCount,
  restoreReferenceSlots,
} from "./marketing-video-reference-upload";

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

const referenceUrl = (name: string) =>
  `https://img.berryon.art/users/user-1/marketing-tools/uploads/${name}.png`;
const referenceUpload = { body: "One photo per person.", max: 2 as const, title: "Upload photos" };

test("clamps reference upload slots to what the selected model accepts", () => {
  assert.equal(
    resolveVideoReferenceSlotCount({ ...referenceUpload, required: true }, "seedance-2.0"),
    2,
  );
  assert.equal(resolveVideoReferenceSlotCount({ ...referenceUpload, max: 1 }, "seedance-2.0"), 1);
  assert.equal(resolveVideoReferenceSlotCount(referenceUpload, "seedance-2.5"), 0);
  assert.equal(resolveVideoReferenceSlotCount(undefined, "seedance-2.0"), 0);
});

test("builds a reference-mode request body that the shared schema accepts", () => {
  const body = buildMarketingVideoRequestBody({
    aspectRatio: "9:16",
    duration: 4,
    model: "seedance-2.0",
    prompt: "Two friends pose inside an orange photo booth.",
    referenceImages: [referenceUrl("one"), null, referenceUrl("two")],
    resolution: "480p",
  });

  assert.deepEqual(body.referenceImages, [referenceUrl("one"), referenceUrl("two")]);
  assert.equal(body.videoInputMode, "reference");
  assert.equal(marketingVideoGenerateSchema.safeParse(body).success, true);
});

test("keeps text-to-video request bodies unchanged without uploaded references", () => {
  const body = buildMarketingVideoRequestBody({
    aspectRatio: "16:9",
    duration: 5,
    model: "seedance-2.5",
    prompt: "A potter smiles.",
    referenceImages: [null, null],
  });

  assert.equal(body.referenceImages, undefined);
  assert.equal(body.videoInputMode, undefined);
  assert.equal(body.resolution, undefined);
  assert.equal(marketingVideoGenerateSchema.safeParse(body).success, true);
});

test("requires every reference slot only when the upload is required", () => {
  const slots = [referenceUrl("one"), null];
  assert.equal(
    isReferenceUploadReady({
      referenceImages: slots,
      referenceUpload: { ...referenceUpload, required: true },
      slotCount: 2,
    }),
    false,
  );
  assert.equal(
    isReferenceUploadReady({
      referenceImages: [referenceUrl("one"), referenceUrl("two")],
      referenceUpload: { ...referenceUpload, required: true },
      slotCount: 2,
    }),
    true,
  );
  assert.equal(
    isReferenceUploadReady({ referenceImages: slots, referenceUpload, slotCount: 2 }),
    true,
  );
  assert.equal(
    isReferenceUploadReady({ referenceImages: [], referenceUpload: undefined, slotCount: 0 }),
    true,
  );
});

test("restores pending uploads as previewable reference slots", () => {
  const slots = restoreReferenceSlots([referenceUrl("one"), referenceUrl("two")]);

  assert.equal(slots.length, 2);
  assert.equal(slots[1]?.url, referenceUrl("two"));
  assert.equal(slots[1]?.previewUrl, referenceUrl("two"));
  assert.deepEqual(restoreReferenceSlots(undefined), []);
});

test("carries an explicit silent-audio request through the body builder", () => {
  const input = {
    aspectRatio: "9:16" as const,
    duration: 4,
    model: "seedance-2.0" as const,
    prompt: "Two friends pose inside an orange photo booth.",
    resolution: "480p" as const,
  };
  const silent = buildMarketingVideoRequestBody({ ...input, generateAudio: false });
  const audible = buildMarketingVideoRequestBody(input);

  assert.equal(silent.generateAudio, false);
  assert.equal(audible.generateAudio, undefined);
  const parsed = marketingVideoGenerateSchema.parse(silent);
  assert.equal(parsed.generateAudio, false);
  assert.equal(marketingVideoGenerateSchema.safeParse(audible).success, true);
  // Pending requests are persisted as JSON and re-parsed on the auth-resume path.
  const restored = marketingVideoGenerateSchema.parse(JSON.parse(JSON.stringify(silent)));
  assert.equal(restored.generateAudio, false);
});
