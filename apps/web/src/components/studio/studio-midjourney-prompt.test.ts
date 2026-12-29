import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inspectStudioMidjourneyPrompt } from "./studio-midjourney-prompt";

const BASE_OPTIONS = { hd: false, raw: false, referenceStrength: 1 };

describe("studio-midjourney-prompt", () => {
  it("returns null for non-Midjourney models", () => {
    assert.equal(
      inspectStudioMidjourneyPrompt({
        modelId: "nano-banana-3",
        prompt: "Editorial portrait",
        aspectRatio: "1:1",
        midjourneyOptions: BASE_OPTIONS,
        hasReferenceImages: false,
      }),
      null,
    );
  });

  it("matches server compiled length across aspect, quality flags, and paragraph breaks", () => {
    assert.deepEqual(
      inspectStudioMidjourneyPrompt({
        modelId: "midjourney-v8.2",
        prompt: `${"a".repeat(1000)} --ar 3:4`,
        aspectRatio: "1:1",
        midjourneyOptions: BASE_OPTIONS,
        hasReferenceImages: false,
      }),
      { hasProse: true, compiledLength: 1017 },
    );

    assert.deepEqual(
      inspectStudioMidjourneyPrompt({
        modelId: "midjourney-v8.2",
        prompt: `${"a".repeat(1001)} --q 2`,
        aspectRatio: "1:1",
        midjourneyOptions: BASE_OPTIONS,
        hasReferenceImages: false,
      }),
      { hasProse: true, compiledLength: 1018 },
    );

    assert.deepEqual(
      inspectStudioMidjourneyPrompt({
        modelId: "midjourney-v8.2",
        prompt: `${"a".repeat(990)}\n\n${"b".repeat(15)}`,
        aspectRatio: "1:1",
        midjourneyOptions: BASE_OPTIONS,
        hasReferenceImages: false,
      }),
      { hasProse: true, compiledLength: 1024 },
    );
  });

  it("rejects empty and flag-only prompts across Midjourney v7, v8.1, and v8.2", () => {
    for (const modelId of ["midjourney-v7", "midjourney-v8.1", "midjourney-v8.2"] as const) {
      for (const prompt of ["", "   ", "--raw", "--q 2 --ar 16:9", "/imagine --hd"]) {
        assert.deepEqual(
          inspectStudioMidjourneyPrompt({
            modelId,
            prompt,
            aspectRatio: "1:1",
            midjourneyOptions: BASE_OPTIONS,
            hasReferenceImages: false,
          }),
          { hasProse: false, compiledLength: 0 },
        );
      }
    }
  });

  it("normalizes /imagine prefix, smart dashes, --no terms, and structured options identically", () => {
    const res = inspectStudioMidjourneyPrompt({
      modelId: "midjourney-v8.2",
      prompt: "/imagine prompt: glass bottle \u2014ar 16:9 --no watermark, blur --style raw",
      aspectRatio: "3:4",
      midjourneyOptions: { hd: true, raw: false, referenceStrength: 2 },
      hasReferenceImages: true,
    });
    assert.deepEqual(res, {
      hasProse: true,
      compiledLength: "glass bottle --no watermark, blur --v 8.2 --ar 3:4 --iw 2 --hd --raw".length,
    });

    const v7 = inspectStudioMidjourneyPrompt({
      modelId: "midjourney-v7",
      prompt: "studio lamp",
      aspectRatio: "auto",
      midjourneyOptions: { hd: true, raw: true, referenceStrength: 1 },
      hasReferenceImages: false,
    });
    assert.deepEqual(v7, {
      hasProse: true,
      compiledLength: "studio lamp --v 7 --ar 1:1 --raw".length,
    });
  });
});
