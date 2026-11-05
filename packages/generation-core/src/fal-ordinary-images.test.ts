import { describe, expect, it } from "vitest";
import {
  buildFalOrdinaryImageSubmission,
  FAL_ORDINARY_IMAGE_MODEL_CONFIGS,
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
  [
    "gpt-image-2.6-flare",
    "openai/gpt-image-2.6/flare/text-to-image",
    { image_size: { width: 1024, height: 1024 } },
  ],
  [
    "gpt-image-2.6-sunburst",
    "openai/gpt-image-2.6/sunburst/text-to-image",
    { image_size: { width: 1024, height: 1024 } },
  ],
] as const;

describe("fal ordinary image endpoint and input contract", () => {
  it("keeps the source model allowlist and text endpoints explicit", () => {
    expect(Object.keys(FAL_ORDINARY_IMAGE_MODEL_CONFIGS)).toEqual([
      "nano-banana-2",
      "nano-banana-2.1",
      "nano-banana-pro",
      "seedream-4.5",
      "seedream-5-lite",
      "flux-2-pro",
      "gpt-image-1.5",
      "gpt-image-2",
      "gpt-image-2.6-flare",
      "gpt-image-2.6-sunburst",
      "ideogram-4.5",
      "flux-3-image",
    ]);

    for (const [model, endpoint] of TEXT_CASES) {
      expect(getFalOrdinaryImageEndpoint(model)).toBe(endpoint);
    }
  });

  it.each(TEXT_CASES)("builds the %s text-to-image shape", (model, endpoint, sizeShape) => {
    const result = buildFalOrdinaryImageSubmission({
      ...BASE_REQUEST,
      model,
      ...(model === "gpt-image-2" || model.startsWith("gpt-image-2.6")
        ? { aspectRatio: "1:1", width: 1024, height: 1024 }
        : {}),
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
        ...(model === "gpt-image-2" || model.startsWith("gpt-image-2.6")
          ? { num_images: 1, output_format: "png" }
          : {}),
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

describe("Nano Banana 2.1 contract", () => {
  const request = { ...BASE_REQUEST, model: "nano-banana-2.1" };

  it("uses fixed quote defaults for every approved size and ratio in generation and editing", () => {
    const ratios = [
      "auto",
      "1:1",
      "3:2",
      "2:3",
      "3:4",
      "4:3",
      "4:5",
      "5:4",
      "9:16",
      "16:9",
      "21:9",
      "1:4",
      "4:1",
      "1:8",
      "8:1",
    ];
    const references = Array.from({ length: 14 }, (_, index) => `https://img.example/${index}.png`);
    for (const imageSize of ["1K", "2K", "4K"]) {
      for (const aspectRatio of ratios) {
        for (const referenceImages of [undefined, references]) {
          expect(
            buildFalOrdinaryImageSubmission({
              ...request,
              imageSize,
              aspectRatio,
              referenceImages,
              quality: "high",
            }),
          ).toEqual({
            endpoint: referenceImages ? "google/nano-banana-2.1/edit" : "google/nano-banana-2.1",
            mode: referenceImages ? "reference-image-edit" : "text-to-image",
            input: {
              prompt: BASE_REQUEST.prompt,
              resolution: imageSize,
              aspect_ratio: aspectRatio,
              num_images: 1,
              output_format: "png",
              thinking_level: "medium",
              enable_web_search: false,
              limit_generations: true,
              ...(referenceImages ? { image_urls: referenceImages } : {}),
            },
          });
        }
      }
    }
  });

  it("accepts the prompt boundaries and empty references without selecting edit", () => {
    for (const length of [3, 4000]) {
      expect(
        buildFalOrdinaryImageSubmission({
          ...request,
          prompt: "x".repeat(length),
          referenceImages: [],
        }).endpoint,
      ).toBe("google/nano-banana-2.1");
    }
  });

  it.each([
    [{ prompt: "ab" }, "between 3 and 4000"],
    [{ prompt: "x".repeat(4001) }, "between 3 and 4000"],
    [{ numberOfImages: 0 }, "positive integer"],
    [{ numberOfImages: 2 }, "batch generation"],
    [{ imageSize: "0.5K" }, "only 1K, 2K, or 4K"],
    [{ imageSize: "3K" }, "only 1K, 2K, or 4K"],
    [{ aspectRatio: "2:1" }, "aspect ratio"],
    [{ referenceImages: Array(15).fill("https://img.example/ref.png") }, "at most 14"],
    [{ referenceImages: ["data:image/png;base64,AAAA"] }, "HTTP(S) URL"],
  ])("rejects unsupported request %j before submission", (override, error) => {
    expect(() => buildFalOrdinaryImageSubmission({ ...request, ...override })).toThrow(error);
  });
});

describe("Ideogram 4.5 and FLUX.3 Image contracts", () => {
  it("maps every approved Ideogram size and ratio exactly", () => {
    const ratios = ["1:1", "3:2", "2:3", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"];
    const dimensions = {
      "1K": [
        [1024, 1024],
        [1248, 832],
        [832, 1248],
        [864, 1152],
        [1152, 864],
        [896, 1120],
        [1120, 896],
        [720, 1280],
        [1280, 720],
      ],
      "2K": [
        [2048, 2048],
        [2496, 1664],
        [1664, 2496],
        [1728, 2304],
        [2304, 1728],
        [1792, 2240],
        [2240, 1792],
        [1440, 2560],
        [2560, 1440],
      ],
    };
    for (const size of ["1K", "2K"] as const) {
      for (const [index, ratio] of ratios.entries()) {
        const [width, height] = dimensions[size][index];
        expect(
          buildFalOrdinaryImageSubmission({
            ...BASE_REQUEST,
            model: "ideogram-4.5",
            imageSize: size,
            aspectRatio: ratio,
            numberOfImages: 4,
            quality: "high",
          }),
        ).toEqual({
          endpoint: "ideogram/v4.5",
          mode: "text-to-image",
          input: {
            prompt: BASE_REQUEST.prompt,
            image_size: { width, height },
            quality: "high",
            enable_prompt_expansion: false,
            num_images: 4,
          },
        });
      }
    }
    expect(
      buildFalOrdinaryImageSubmission({
        ...BASE_REQUEST,
        model: "ideogram-4.5",
        aspectRatio: "auto",
        quality: "medium",
      }).input.image_size,
    ).toEqual({ width: 1024, height: 1024 });
  });

  it("edits Ideogram's first image at high precision and keeps its geometry", () => {
    const urls = Array.from({ length: 5 }, (_, index) => `https://img.example/${index}.png`);
    expect(
      buildFalOrdinaryImageSubmission({
        ...BASE_REQUEST,
        model: "ideogram-4.5",
        imageSize: "2K",
        aspectRatio: "auto",
        quality: "low",
        referenceImages: urls,
      }),
    ).toEqual({
      endpoint: "ideogram/v4.5/edit",
      mode: "reference-image-edit",
      input: {
        prompt: BASE_REQUEST.prompt,
        image_url: urls[0],
        reference_image_urls: urls.slice(1),
        edit_precision: "high",
        image_size: "auto",
        quality: "low",
        num_images: 1,
      },
    });
  });

  it("uses FLUX.3 1K inputs and the edit image_urls contract", () => {
    const text = buildFalOrdinaryImageSubmission({
      ...BASE_REQUEST,
      model: "flux-3-image",
      aspectRatio: "21:9",
    });
    expect(text).toEqual({
      endpoint: "blackforestlabs/flux-3/text-to-image",
      mode: "text-to-image",
      input: {
        prompt: BASE_REQUEST.prompt,
        resolution: "1k",
        aspect_ratio: "21:9",
        output_format: "png",
        enable_prompt_expansion: false,
      },
    });
    const urls = Array.from({ length: 10 }, (_, index) => `https://img.example/${index}.png`);
    expect(
      buildFalOrdinaryImageSubmission({
        ...BASE_REQUEST,
        model: "flux-3-image",
        aspectRatio: "auto",
        referenceImages: urls,
      }),
    ).toEqual({
      endpoint: "blackforestlabs/flux-3/edit-image",
      mode: "reference-image-edit",
      input: {
        prompt: BASE_REQUEST.prompt,
        resolution: "1k",
        aspect_ratio: "auto",
        output_format: "png",
        enable_prompt_expansion: false,
        image_urls: urls,
      },
    });
  });

  it("rejects unsupported sizes, ratios, quality, counts and reference limits", () => {
    const ideogram = { ...BASE_REQUEST, model: "ideogram-4.5", quality: "medium" };
    const flux = { ...BASE_REQUEST, model: "flux-3-image" };
    expect(() => buildFalOrdinaryImageSubmission({ ...ideogram, imageSize: "3K" })).toThrow(
      "only 1K or 2K",
    );
    expect(() => buildFalOrdinaryImageSubmission({ ...ideogram, aspectRatio: "21:9" })).toThrow(
      "aspect ratio",
    );
    expect(() => buildFalOrdinaryImageSubmission({ ...ideogram, quality: "ultra" })).toThrow(
      "quality",
    );
    expect(() => buildFalOrdinaryImageSubmission({ ...ideogram, quality: undefined })).toThrow(
      "quality is required",
    );
    expect(() => buildFalOrdinaryImageSubmission({ ...ideogram, numberOfImages: 5 })).toThrow(
      "between 1 and 4",
    );
    expect(() =>
      buildFalOrdinaryImageSubmission({
        ...ideogram,
        referenceImages: Array(6).fill("https://img.example/ref.png"),
      }),
    ).toThrow("at most 5");
    expect(() => buildFalOrdinaryImageSubmission({ ...flux, imageSize: "2K" })).toThrow("only 1K");
    expect(() => buildFalOrdinaryImageSubmission({ ...flux, aspectRatio: "8:1" })).toThrow(
      "aspect ratio",
    );
    expect(() => buildFalOrdinaryImageSubmission({ ...flux, quality: "medium" })).toThrow(
      "does not support quality",
    );
    expect(() => buildFalOrdinaryImageSubmission({ ...flux, numberOfImages: 2 })).toThrow(
      "batch generation",
    );
    expect(() =>
      buildFalOrdinaryImageSubmission({
        ...flux,
        referenceImages: Array(11).fill("https://img.example/ref.png"),
      }),
    ).toThrow("at most 10");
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

describe("GPT Image 2.6 contract", () => {
  it.each(["gpt-image-2.6-flare", "gpt-image-2.6-sunburst"] as const)(
    "maps %s text, custom size, quality, and reference edits",
    (model) => {
      const request = {
        ...BASE_REQUEST,
        aspectRatio: "1:1",
        height: 1024,
        model,
        numberOfImages: 3,
        quality: "medium",
        width: 1536,
      };

      expect(buildFalOrdinaryImageSubmission(request)).toEqual({
        endpoint: getFalOrdinaryImageEndpoint(model),
        mode: "text-to-image",
        input: {
          prompt: "A ceramic cup",
          image_size: { width: 1536, height: 1024 },
          quality: "medium",
          num_images: 3,
          output_format: "png",
        },
      });
      expect(
        buildFalOrdinaryImageSubmission({ ...request, aspectRatio: "auto" }).input.image_size,
      ).toBe("auto");
      // fal accepts up to 10 outputs and 16 reference images for 2.6.
      expect(
        buildFalOrdinaryImageSubmission({ ...request, numberOfImages: 10 }).input.num_images,
      ).toBe(10);
      expect(() => buildFalOrdinaryImageSubmission({ ...request, numberOfImages: 11 })).toThrow(
        "between 1 and 10",
      );

      const references = Array.from(
        { length: 16 },
        (_, index) => `https://img.example/${index}.png`,
      );
      const edit = buildFalOrdinaryImageSubmission({ ...request, referenceImages: references });
      expect(edit.endpoint).toBe(getFalOrdinaryImageEditEndpoint(model));
      expect(edit.input.image_urls).toEqual(references);
      expect(() =>
        buildFalOrdinaryImageSubmission({
          ...request,
          referenceImages: [...references, "https://img.example/extra.png"],
        }),
      ).toThrow("at most 16");
    },
  );
});

describe("GPT Image 2.6 animated GIF output", () => {
  it.each(["gpt-image-2.6-flare", "gpt-image-2.6-sunburst"] as const)(
    "maps GIF output for %s",
    (model) => {
      expect(
        buildFalOrdinaryImageSubmission({
          ...BASE_REQUEST,
          model,
          aspectRatio: "1:1",
          frameCount: 16,
          frameDurationMs: 100,
          height: 640,
          numberOfImages: 1,
          outputFormat: "gif",
          quality: "low",
          width: 640,
        }),
      ).toEqual({
        endpoint: getFalOrdinaryImageEndpoint(model),
        mode: "text-to-image",
        input: {
          prompt: "A ceramic cup",
          image_size: { width: 640, height: 640 },
          quality: "low",
          output_format: "gif",
          frame_count: 16,
          frame_duration_ms: 100,
          num_images: 1,
        },
      });
    },
  );

  it("rejects unsupported GIF combinations before submission", () => {
    const gif = {
      ...BASE_REQUEST,
      frameCount: 16,
      frameDurationMs: 100,
      height: 640,
      outputFormat: "gif" as const,
      quality: "low" as const,
      width: 640,
    };
    expect(() => buildFalOrdinaryImageSubmission({ ...gif, model: "gpt-image-2" })).toThrow(
      "does not support GIF output",
    );
    expect(() =>
      buildFalOrdinaryImageSubmission({
        ...gif,
        model: "gpt-image-2.6-flare",
        referenceImages: ["https://img.example/reference.png"],
      }),
    ).toThrow("not supported for image edits");
    expect(() =>
      buildFalOrdinaryImageSubmission({ ...gif, model: "gpt-image-2.6-flare", numberOfImages: 2 }),
    ).toThrow("one animation per request");
    expect(() =>
      buildFalOrdinaryImageSubmission({ ...gif, frameCount: 65, model: "gpt-image-2.6-flare" }),
    ).toThrow("between 2 and 64");
    expect(() =>
      buildFalOrdinaryImageSubmission({
        ...gif,
        frameDurationMs: 25,
        model: "gpt-image-2.6-flare",
      }),
    ).toThrow("multiple of 10");
    expect(() =>
      buildFalOrdinaryImageSubmission({
        ...gif,
        height: 1024,
        model: "gpt-image-2.6-flare",
        width: 1024,
      }),
    ).toThrow("total pixels");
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
