import { describe, expect, it } from "vitest";
import {
  FAL_ORDINARY_IMAGE_MODEL_CONFIGS,
  buildFalOrdinaryImageSubmission,
  getFalOrdinaryImageEditEndpoint,
  getFalOrdinaryImageEndpoint,
  parseFalOrdinaryImageQueueStatus,
  parseFalOrdinaryImageResult,
  parseFalOrdinaryImageSubmissionResponse,
} from "./fal-ordinary-images";

const BASE_REQUEST = {
  prompt: "A ceramic cup",
  aspectRatio: "1:1",
  imageSize: "1K",
  numberOfImages: 1,
};

const TEXT_CASES = [
  ["nano-banana-2", "fal-ai/nano-banana-2", { resolution: "1K", aspect_ratio: "1:1" }],
  ["nano-banana-pro", "fal-ai/nano-banana-pro", { resolution: "1K", aspect_ratio: "1:1" }],
  [
    "seedream-4.5",
    "fal-ai/bytedance/seedream/v4.5/text-to-image",
    { image_size: { width: 2366, height: 2366 } },
  ],
  [
    "seedream-5-lite",
    "fal-ai/bytedance/seedream/v5/lite/text-to-image",
    { image_size: { width: 2122, height: 2122 } },
  ],
  ["flux-2-pro", "fal-ai/flux-2-pro", { image_size: { width: 1024, height: 1024 } }],
  ["gpt-image-1.5", "fal-ai/gpt-image-1.5", { image_size: "1024x1024" }],
  ["gpt-image-2", "openai/gpt-image-2", { image_size: { width: 1024, height: 1024 } }],
] as const;

describe("fal ordinary image endpoint and input contract", () => {
  it("keeps the source model allowlist and text endpoints explicit", () => {
    expect(Object.keys(FAL_ORDINARY_IMAGE_MODEL_CONFIGS)).toEqual([
      "nano-banana-2",
      "nano-banana-pro",
      "seedream-4.5",
      "seedream-5-lite",
      "flux-2-pro",
      "gpt-image-1.5",
      "gpt-image-2",
    ]);

    for (const [model, endpoint] of TEXT_CASES) {
      expect(getFalOrdinaryImageEndpoint(model)).toBe(endpoint);
    }
  });

  it.each(TEXT_CASES)("builds the %s text-to-image shape", (model, endpoint, sizeShape) => {
    const result = buildFalOrdinaryImageSubmission({
      ...BASE_REQUEST,
      model,
      ...(model === "gpt-image-2" ? { aspectRatio: "1:1", width: 1024, height: 1024 } : {}),
    });

    expect(result).toEqual({
      endpoint,
      mode: "text-to-image",
      input: {
        prompt: "A ceramic cup",
        ...sizeShape,
        ...(model === "nano-banana-2" || model === "nano-banana-pro"
          ? { num_images: 1, output_format: "png" }
          : {}),
        ...(model === "nano-banana-2" ? { limit_generations: true } : {}),
        ...(model === "seedream-4.5" || model === "seedream-5-lite" ? { num_images: 1 } : {}),
        ...(model === "flux-2-pro" ? { output_format: "png" } : {}),
        ...(model === "gpt-image-1.5" ? { num_images: 1, output_format: "png" } : {}),
        ...(model === "gpt-image-2" ? { num_images: 1, output_format: "png" } : {}),
      },
    });
  });

  it("faithfully applies seedream pixel targets and flux dimensions", () => {
    const seedream = buildFalOrdinaryImageSubmission({
      ...BASE_REQUEST,
      model: "seedream-4.5",
      aspectRatio: "16:9",
      imageSize: "2K",
      numberOfImages: 3,
    });
    expect(seedream.input).toMatchObject({ num_images: 3 });
    const seedreamSize = seedream.input.image_size as { width: number; height: number };
    expect(seedreamSize.width / seedreamSize.height).toBeCloseTo(16 / 9, 2);

    const flux = buildFalOrdinaryImageSubmission({
      ...BASE_REQUEST,
      model: "flux-2-pro",
      aspectRatio: "3:2",
      imageSize: "2K",
    });
    expect(flux.input).toEqual({
      prompt: "A ceramic cup",
      image_size: { width: 2048, height: 1365 },
      output_format: "png",
    });
    expect(flux.input).not.toHaveProperty("num_images");
  });

  it("maps gpt quality and custom-size forms without leaking unsupported fields", () => {
    expect(
      buildFalOrdinaryImageSubmission({
        ...BASE_REQUEST,
        model: "gpt-image-1.5",
        aspectRatio: "3:2",
        quality: "high",
        numberOfImages: 2,
      }).input,
    ).toMatchObject({ image_size: "1536x1024", quality: "high", num_images: 2 });

    expect(
      buildFalOrdinaryImageSubmission({
        ...BASE_REQUEST,
        model: "gpt-image-2",
        aspectRatio: "auto",
        quality: "medium",
        width: 4096,
        height: 2160,
      }).input,
    ).toEqual({
      prompt: "A ceramic cup",
      image_size: "auto",
      quality: "medium",
      num_images: 1,
      output_format: "png",
    });

    expect(
      buildFalOrdinaryImageSubmission({
        ...BASE_REQUEST,
        model: "seedream-4.5",
        quality: "high",
      }).input,
    ).not.toHaveProperty("quality");
  });

  it("switches every model to its explicit edit endpoint and passes only URLs", () => {
    for (const [model] of TEXT_CASES) {
      const result = buildFalOrdinaryImageSubmission({
        ...BASE_REQUEST,
        model,
        referenceImages: ["https://img.berryon.art/reference.png"],
      });
      expect(result.endpoint).toBe(getFalOrdinaryImageEditEndpoint(model));
      expect(result.mode).toBe("reference-image-edit");
      expect(result.input.image_urls).toEqual(["https://img.berryon.art/reference.png"]);
    }
  });
});

describe("fal ordinary image queue parsers", () => {
  it("parses the queue submission and all queue states", () => {
    expect(parseFalOrdinaryImageSubmissionResponse({ request_id: "req-1" })).toEqual({
      providerRequestId: "req-1",
    });
    expect(parseFalOrdinaryImageQueueStatus({ status: "IN_QUEUE" })).toBe("queued");
    expect(parseFalOrdinaryImageQueueStatus({ status: "IN_PROGRESS" })).toBe("in_progress");
    expect(parseFalOrdinaryImageQueueStatus({ status: "COMPLETED" })).toBe("completed");
  });

  it("returns only provider URLs and scalar image metadata", () => {
    expect(
      parseFalOrdinaryImageResult({
        images: [
          {
            url: "https://v3.fal.media/result.png",
            content_type: "image/png",
            width: 1024,
            height: 1024,
            bytes: "must not escape parser",
          },
        ],
        binary: new Uint8Array([1, 2, 3]),
      }),
    ).toEqual([
      {
        sourceUrl: "https://v3.fal.media/result.png",
        contentType: "image/png",
        width: 1024,
        height: 1024,
        index: 0,
      },
    ]);
  });
});

describe("fal ordinary image validation", () => {
  it.each([
    ["unknown-model", "Unknown fal ordinary image model"],
    ["", "Unknown fal ordinary image model"],
  ])("rejects %s before building an input", (model, message) => {
    expect(() => buildFalOrdinaryImageSubmission({ ...BASE_REQUEST, model })).toThrow(message);
  });

  it("rejects malformed references, invalid counts, quality, and result envelopes", () => {
    expect(() =>
      buildFalOrdinaryImageSubmission({
        ...BASE_REQUEST,
        model: "gpt-image-2",
        referenceImages: ["data:image/png;base64,AAAA"],
      }),
    ).toThrow("HTTP(S) URL");
    expect(() =>
      buildFalOrdinaryImageSubmission({ ...BASE_REQUEST, model: "flux-2-pro", numberOfImages: 2 }),
    ).toThrow("does not support batch generation");
    expect(() =>
      buildFalOrdinaryImageSubmission({
        ...BASE_REQUEST,
        model: "gpt-image-1.5",
        quality: "ultra",
      }),
    ).toThrow("quality must be");
    expect(() => parseFalOrdinaryImageQueueStatus({ status: "DONE" })).toThrow("unknown status");
    expect(() =>
      parseFalOrdinaryImageResult({ data: { images: [{ url: "https://x.test/a.png" }] } }),
    ).toThrow("at least one image");
    expect(() =>
      parseFalOrdinaryImageResult({ images: [{ url: "data:image/png;base64,AAAA" }] }),
    ).toThrow("URL is invalid");
  });
});
