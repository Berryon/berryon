import assert from "node:assert/strict";
import test from "node:test";
import { marketingPrivateAvatarVideoGenerateSchema } from "@repo/shared";
import {
  buildPrivateAvatarRequestBody,
  isPrivateAvatarClientTimeout,
  isPrivateAvatarReady,
  PRIVATE_AVATAR_CLIENT_TIMEOUT_MS,
  type PrivateAvatarConfig,
  resolvePrivateAvatarReviewFailure,
} from "./marketing-video-private-avatar";

const referenceUrl = (name: string) =>
  `https://img.berryon.ai/users/user-1/marketing-tools/uploads/${name}.png`;

const config: PrivateAvatarConfig = {
  body: "One clear front-facing photo per person or pet.",
  consentLabel: "I have permission to use both photos.",
  max: 2,
  photosModeLabel: "Use your own photos",
  photosNote: "Photos are used for the review and your clip only.",
  presetsModeLabel: "No photos — AI duo",
  providerErrorMessage: "Review could not be completed. Nothing was charged.",
  refusedMessage: "Review refused these photos. Nothing was charged.",
  required: true,
  reviewingLabel: "Reviewing photos…",
  reviewingNote: "The review usually takes a few seconds.",
  timeoutMessage: "The review is still running. Nothing was charged, retry.",
  title: "Upload two photos",
};

test("consent gate: needs consent plus every required upload before submit", () => {
  const ready = (overrides: Partial<Parameters<typeof isPrivateAvatarReady>[0]>) =>
    isPrivateAvatarReady({
      config,
      consent: true,
      referenceImages: [referenceUrl("one"), referenceUrl("two")],
      slotCount: 2,
      ...overrides,
    });

  assert.equal(ready({}), true);
  assert.equal(ready({ consent: false }), false);
  assert.equal(ready({ referenceImages: [referenceUrl("one"), null] }), false);
  assert.equal(ready({ referenceImages: [referenceUrl("one"), null], slotCount: 1 }), true);
  assert.equal(ready({ config: { ...config, required: false }, referenceImages: [] }), false);
  assert.equal(ready({ config: undefined }), false);
  assert.equal(ready({ slotCount: 0 }), false);
});

test("private-avatar request body carries consent, 1-2 uploaded photos, and the page slug", () => {
  const input = {
    aspectRatio: "9:16" as const,
    consent: true,
    duration: 4,
    generateAudio: false,
    model: "seedance-2.0" as const,
    prompt: "  Two friends perform on the orange set.  ",
    referenceImages: [referenceUrl("one"), referenceUrl("two")],
    resolution: "480p" as const,
    toolSlug: "hotel-lobby-ai",
  };

  const body = buildPrivateAvatarRequestBody(input);
  assert.deepEqual(body, {
    aspectRatio: "9:16",
    consent: true,
    duration: 4,
    generateAudio: false,
    model: "seedance-2.0",
    prompt: "Two friends perform on the orange set.",
    referenceImages: [referenceUrl("one"), referenceUrl("two")],
    resolution: "480p",
    toolSlug: "hotel-lobby-ai",
  });
  // The body is exactly what the private-avatar endpoint's strict schema validates.
  assert.equal(marketingPrivateAvatarVideoGenerateSchema.safeParse(body).success, true);
  assert.equal(
    buildPrivateAvatarRequestBody({ ...input, toolSlug: "ai-christmas-video" })?.toolSlug,
    "ai-christmas-video",
  );
  // Surrounding whitespace is normalized, matching the shared schema.
  assert.equal(
    buildPrivateAvatarRequestBody({ ...input, toolSlug: "  hotel-lobby-ai  " })?.toolSlug,
    "hotel-lobby-ai",
  );
  for (const toolSlug of [
    "",
    "   ",
    "Hotel-Lobby-AI",
    "hotel lobby ai",
    "hotel_lobby_ai",
    "hotel--lobby",
    "x".repeat(101),
  ]) {
    assert.equal(buildPrivateAvatarRequestBody({ ...input, toolSlug }), null);
  }
  assert.equal(
    buildPrivateAvatarRequestBody({ ...input, referenceImages: [referenceUrl("one")] })
      ?.referenceImages.length,
    1,
  );
  assert.equal(buildPrivateAvatarRequestBody({ ...input, consent: false }), null);
  assert.equal(buildPrivateAvatarRequestBody({ ...input, referenceImages: [] }), null);
  assert.equal(
    buildPrivateAvatarRequestBody({ ...input, model: "seedance-2.5" as "seedance-2.0" }),
    null,
  );
  assert.equal(
    buildPrivateAvatarRequestBody({
      ...input,
      referenceImages: [referenceUrl("one"), referenceUrl("two"), referenceUrl("three")],
    }),
    null,
  );
});

test("review refusals stop retries while pending and provider failures stay retryable", () => {
  assert.deepEqual(resolvePrivateAvatarReviewFailure({ copy: config, status: 422 }), {
    kind: "refused",
    message: config.refusedMessage,
    retryable: false,
  });
  assert.deepEqual(resolvePrivateAvatarReviewFailure({ copy: config, status: 503 }), {
    kind: "timeout",
    message: config.timeoutMessage,
    retryable: true,
  });
  assert.deepEqual(
    resolvePrivateAvatarReviewFailure({
      code: "MODEL_PROVIDER_UNAVAILABLE",
      copy: config,
      status: 503,
    }),
    {
      kind: "provider",
      message: config.providerErrorMessage,
      retryable: true,
    },
  );
  assert.deepEqual(resolvePrivateAvatarReviewFailure({ copy: config, status: 502 }), {
    kind: "provider",
    message: config.providerErrorMessage,
    retryable: true,
  });
  // Final API codes (mapped by status; the code only disambiguates the unconfigured 503).
  assert.equal(
    resolvePrivateAvatarReviewFailure({
      code: "PRIVATE_AVATAR_REVIEW_REFUSED",
      copy: config,
      status: 422,
    })?.kind,
    "refused",
  );
  assert.equal(
    resolvePrivateAvatarReviewFailure({
      code: "PRIVATE_AVATAR_REVIEW_TIMEOUT",
      copy: config,
      status: 503,
    })?.kind,
    "timeout",
  );
  assert.equal(
    resolvePrivateAvatarReviewFailure({
      code: "PRIVATE_AVATAR_PROVIDER_ERROR",
      copy: config,
      status: 502,
    })?.kind,
    "provider",
  );
  assert.equal(
    resolvePrivateAvatarReviewFailure({
      code: "SERVICE_UNAVAILABLE",
      copy: config,
      status: 503,
    })?.kind,
    "provider",
  );
  // Other statuses fall back to the existing video submission error mapping.
  assert.equal(resolvePrivateAvatarReviewFailure({ copy: config, status: 400 }), null);
  assert.equal(resolvePrivateAvatarReviewFailure({ copy: config, status: 402 }), null);
  assert.equal(resolvePrivateAvatarReviewFailure({ copy: config }), null);
});

test("client aborts are treated as review timeouts", () => {
  assert.equal(isPrivateAvatarClientTimeout(new DOMException("timed out", "TimeoutError")), true);
  assert.equal(isPrivateAvatarClientTimeout(new DOMException("aborted", "AbortError")), true);
  assert.equal(isPrivateAvatarClientTimeout(new Error("timed out")), false);
  assert.equal(PRIVATE_AVATAR_CLIENT_TIMEOUT_MS, 120_000);
});
