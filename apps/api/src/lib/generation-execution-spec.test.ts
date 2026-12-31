import { parseGenerationExecutionSpec } from "@repo/generation-core";
import {
  type GenerateVideoTaskRequest,
  type PricingTariffSnapshot,
  setActivePricingTariffs,
} from "@repo/shared";
import { describe, expect, it } from "vitest";
import { buildFalVideoRequest } from "./fal-video-request";
import {
  attachGenerationExecutionSpec,
  compileGenerationExecutionSpec,
} from "./generation-execution-spec";

describe("compileGenerationExecutionSpec", () => {
  it("pins a single fal image with explicit camera and output geometry", () => {
    const request = {
      projectId: "project",
      imageData: "https://img.berryon.ai/source.png",
      horizontal: -45,
      vertical: 30,
      zoom: 5,
      outputSize: { width: 1312, height: 752 },
    };
    expect(
      parseGenerationExecutionSpec(
        compileGenerationExecutionSpec({ type: "image_angle", request }, "fal"),
      ),
    ).toEqual({
      version: 1,
      adapterKind: "fal-image",
      endpoint: "fal-ai/qwen-image-edit-2511-multiple-angles",
      input: {
        image_urls: [request.imageData],
        horizontal_angle: 315,
        vertical_angle: 30,
        zoom: 5,
        image_size: request.outputSize,
        num_images: 1,
        enable_safety_checker: true,
        output_format: "png",
      },
    });
  });
  it("uses identical reviewed fal submissions for all four Muse endpoints", () => {
    const image = "https://cdn.berryon.ai/assets/a.jpg";
    const audio = "https://cdn.berryon.ai/assets/a.wav";
    const video = "https://cdn.berryon.ai/assets/a.mp4";
    const references = {
      referenceImages: [image],
      referenceAudios: [audio],
      videoInputMode: "reference" as const,
    };
    for (const [mode, media, expectedMedia] of [
      ["text", {}, {}],
      [
        "image",
        { videoInputMode: "first-frame" as const, referenceImages: [image] },
        { image_url: image },
      ],
      ["reference", references, { reference_image_urls: [image], reference_audio_urls: [audio] }],
      [
        "video",
        { ...references, referenceVideos: [video], referenceVideoSeconds: [4.25] },
        { reference_image_urls: [image], reference_audio_urls: [audio], video_urls: [video] },
      ],
    ] satisfies Array<[string, Partial<GenerateVideoTaskRequest>, object]>) {
      const request = {
        model: "muse-video-2" as const,
        duration: 30,
        aspectRatio: "21:9" as const,
        prompt: "pan @Video1 @Audio1",
        ...media,
      };
      const spec = compileGenerationExecutionSpec({ type: "video_generate", request }, "fal");
      const endpoint = `meta/muse-video-2/${mode}-to-video`;
      const input = {
        duration: 30,
        aspect_ratio: "21:9",
        prompt: request.prompt,
        resolution: "720p",
        ...expectedMedia,
      };
      expect(parseGenerationExecutionSpec(spec)).toEqual({
        version: 1,
        adapterKind: "fal-video",
        endpoint,
        input,
      });
      expect(buildFalVideoRequest(request)).toEqual({ mode: `${mode}-to-video`, endpoint, input });
      const fast = { ...request, model: "muse-video-2-fast" as const };
      expect(
        compileGenerationExecutionSpec({ type: "video_generate", request: fast }, "fal"),
      ).toEqual(spec);
      expect(() => parseGenerationExecutionSpec({ ...spec, endpoint: "other/video" })).toThrow();
    }
  });
  it("compiles all four Muse modes to the APIMart video generation endpoint", () => {
    const image = "https://cdn.berryon.ai/assets/a.jpg";
    const audio = "https://cdn.berryon.ai/assets/a.wav";
    const video = "https://cdn.berryon.ai/assets/a.mp4";
    const references = {
      referenceImages: [image],
      referenceAudios: [audio],
      videoInputMode: "reference" as const,
    };
    for (const [generationType, media, expectedMedia] of [
      ["text_to_video", {}, {}],
      [
        "first_frame",
        { videoInputMode: "first-frame" as const, referenceImages: [image] },
        { first_frame_image: image },
      ],
      ["reference", references, { image_urls: [image], audio_urls: [audio] }],
      [
        "video_to_video",
        { ...references, referenceVideos: [video], referenceVideoSeconds: [4.25] },
        { image_urls: [image], audio_urls: [audio], video_urls: [video] },
      ],
    ] satisfies Array<[string, Partial<GenerateVideoTaskRequest>, object]>) {
      const request = {
        model: "muse-video-2" as const,
        duration: 30,
        aspectRatio: "21:9" as const,
        prompt: "pan @Video1 @Audio1",
        ...media,
      };
      const spec = compileGenerationExecutionSpec({ type: "video_generate", request }, "apimart");
      expect(parseGenerationExecutionSpec(spec)).toEqual({
        version: 1,
        adapterKind: "apimart-video",
        endpoint: "v1/videos/generations",
        input: {
          model: "muse-video-2-ext",
          generation_type: generationType,
          duration: 30,
          aspect_ratio: "21:9",
          prompt: request.prompt,
          resolution: "720p",
          ...expectedMedia,
        },
      });
    }
  });
  it("compiles Nano Banana 2.1 generation and edit to the reviewed fal endpoints", () => {
    const references = ["https://img.berryon.ai/reference.webp"];
    for (const referenceImages of [undefined, references]) {
      const spec = compileGenerationExecutionSpec(
        {
          type: "image_generate",
          request: {
            prompt: "studio product photo",
            model: "nano-banana-2.1",
            aspectRatio: "auto",
            imageSize: "4K",
            numberOfImages: 1,
            referenceImages,
            quality: "high",
          },
        },
        "fal",
      );
      expect(spec).toMatchObject({
        adapterKind: "fal-image",
        endpoint: referenceImages ? "google/nano-banana-2.1/edit" : "google/nano-banana-2.1",
        input: {
          prompt: "studio product photo",
          resolution: "4K",
          aspect_ratio: "auto",
          num_images: 1,
          thinking_level: "medium",
          enable_web_search: false,
          limit_generations: true,
          ...(referenceImages ? { image_urls: referenceImages } : {}),
        },
      });
      expect(spec?.input).not.toHaveProperty("quality");
    }
  });

  it("compiles GPT Image 2.6 generation and reference edits to the reviewed fal endpoints", () => {
    for (const [model, baseEndpoint] of [
      ["gpt-image-2.6-flare", "openai/gpt-image-2.6/flare"],
      ["gpt-image-2.6-sunburst", "openai/gpt-image-2.6/sunburst"],
    ] as const) {
      const edit = compileGenerationExecutionSpec(
        {
          type: "image_generate",
          request: {
            prompt: "studio product photo",
            model,
            aspectRatio: "1:1",
            imageSize: "1K",
            numberOfImages: 2,
            referenceImages: ["https://img.berryon.ai/reference.webp"],
            quality: "medium",
            width: 1024,
            height: 1280,
          },
        },
        "fal",
      );
      expect(edit).toMatchObject({
        adapterKind: "fal-image",
        endpoint: `${baseEndpoint}/edit`,
        input: {
          prompt: "studio product photo",
          image_size: { width: 1024, height: 1280 },
          quality: "medium",
          num_images: 2,
          output_format: "png",
          image_urls: ["https://img.berryon.ai/reference.webp"],
        },
      });

      const text = compileGenerationExecutionSpec(
        {
          type: "image_generate",
          request: {
            prompt: "studio product photo",
            model,
            aspectRatio: "auto",
            imageSize: "1K",
            numberOfImages: 1,
            quality: "low",
          },
        },
        "fal",
      );
      expect(text).toMatchObject({
        adapterKind: "fal-image",
        endpoint: `${baseEndpoint}/text-to-image`,
        input: { image_size: "auto", quality: "low", num_images: 1 },
      });
    }
  });

  it("compiles GPT Image 2.6 animated GIF submissions to the fal text-to-image endpoint", () => {
    const spec = compileGenerationExecutionSpec(
      {
        type: "image_generate",
        request: {
          prompt: "a looping paper boat",
          model: "gpt-image-2.6-sunburst",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
          quality: "low",
          width: 640,
          height: 640,
          outputFormat: "gif",
          frameCount: 16,
          frameDurationMs: 100,
        },
      },
      "fal",
    );

    expect(spec).toMatchObject({
      adapterKind: "fal-image",
      endpoint: "openai/gpt-image-2.6/sunburst/text-to-image",
      input: {
        image_size: { width: 640, height: 640 },
        num_images: 1,
        output_format: "gif",
        frame_count: 16,
        frame_duration_ms: 100,
        quality: "low",
      },
    });
  });

  it("compiles the reviewed Workflow provider submissions", () => {
    expect(
      compileGenerationExecutionSpec(
        {
          type: "image_generate",
          request: {
            prompt: "studio product photo",
            model: "seedream-4.5",
            aspectRatio: "1:1",
            imageSize: "2K",
            numberOfImages: 1,
          },
        },
        "fal",
      ),
    ).toMatchObject({
      version: 1,
      adapterKind: "fal-image",
      endpoint: "fal-ai/bytedance/seedream/v4.5/text-to-image",
    });

    expect(
      compileGenerationExecutionSpec(
        {
          type: "image_generate",
          request: {
            prompt: "campaign image",
            model: "midjourney-v8.2",
            aspectRatio: "16:9",
            imageSize: "2K",
            numberOfImages: 4,
          },
        },
        "apimart",
      ),
    ).toMatchObject({
      adapterKind: "apimart-midjourney",
      endpoint: "v1/midjourney/generations",
      input: { version: "8.2", size: "16:9" },
    });

    expect(
      compileGenerationExecutionSpec(
        {
          type: "image_inpaint",
          request: {
            projectId: "11111111-1111-4111-8111-111111111111",
            prompt: "replace the sky",
            imageData: "https://img.berryon.ai/input.webp",
            maskData: "https://img.berryon.ai/mask.png",
            referenceImages: ["https://img.berryon.ai/ref.png"],
          },
        },
        "apimart",
      ),
    ).toEqual({
      version: 1,
      adapterKind: "apimart-image",
      endpoint: "v1/images/generations",
      input: {
        model: "gemini-nano-banana-3",
        prompt: "replace the sky",
        image_urls: ["https://img.berryon.ai/input.webp", "https://img.berryon.ai/ref.png"],
        mask_url: "https://img.berryon.ai/mask.png",
      },
    });

    expect(
      compileGenerationExecutionSpec(
        {
          type: "video_generate",
          request: {
            prompt: "slow pan",
            model: "seedance-2.0",
            aspectRatio: "16:9",
            duration: 5,
            referenceImages: ["https://img.berryon.ai/reference.webp"],
          },
        },
        "apimart",
      ),
    ).toMatchObject({ adapterKind: "apimart-video", input: { image_urls: [expect.any(String)] } });
  });

  it("compiles only validated catalog text-to-video requests for APIMart", () => {
    const catalogModel: NonNullable<PricingTariffSnapshot["videoModels"]>[number] = {
      id: "catalog-seedance-3.0",
      name: "Seedance 3.0",
      adapter: "apimart-seedance-text-v1",
      upstreamModel: "seedance-3.0",
      durations: [4, 5, 8],
      defaultDuration: 8,
      aspectRatios: ["auto", "16:9", "9:16"],
      defaultResolution: "720p",
      rates: { "480p": 100_000, "720p": 200_000 },
    };
    setActivePricingTariffs({
      schemaVersion: 1,
      revision: "000004-20261219T130000Z-catalog1",
      updatedAt: "2026-12-19T13:00:00Z",
      profiles: {},
      videoModels: [catalogModel],
    });
    try {
      const compiled = compileGenerationExecutionSpec(
        {
          type: "video_generate",
          request: {
            prompt: "A harbor at dawn",
            model: catalogModel.id,
            aspectRatio: "auto",
            duration: 8,
          },
        },
        "apimart",
      );
      expect(compiled).toEqual({
        version: 1,
        adapterKind: "apimart-video",
        endpoint: "v1/videos/generations",
        input: {
          model: "seedance-3.0",
          prompt: "A harbor at dawn",
          duration: 8,
          size: "adaptive",
          resolution: "720p",
          generate_audio: true,
        },
      });
      expect(() =>
        compileGenerationExecutionSpec(
          {
            type: "video_generate",
            request: {
              prompt: "Do not send to fal",
              model: catalogModel.id,
              aspectRatio: "16:9",
              duration: 8,
            },
          },
          "fal",
        ),
      ).toThrow(/only supported by APIMart/);
      expect(() =>
        compileGenerationExecutionSpec(
          {
            type: "video_generate",
            request: {
              prompt: "No media",
              model: catalogModel.id,
              aspectRatio: "16:9",
              duration: 8,
              referenceImages: ["https://img.example/a.png"],
            },
          },
          "apimart",
        ),
      ).toThrow(/text-to-video only/);

      setActivePricingTariffs({
        schemaVersion: 1,
        revision: "000005-20261219T130000Z-delisted",
        updatedAt: "2026-12-19T13:00:00Z",
        profiles: {},
        videoModels: [],
      });
      expect(() =>
        compileGenerationExecutionSpec(
          {
            type: "video_generate",
            request: {
              prompt: "Delisted",
              model: catalogModel.id,
              aspectRatio: "16:9",
              duration: 8,
            },
          },
          "apimart",
        ),
      ).toThrow(/unavailable/);
    } finally {
      setActivePricingTariffs(null);
    }
  });

  it("carries an explicit silent-audio flag into the compiled APIMart video body", () => {
    const request = {
      prompt: "a quiet museum room",
      model: "seedance-2.0" as const,
      aspectRatio: "9:16" as const,
      duration: 4,
      resolution: "480p" as const,
    };

    expect(
      compileGenerationExecutionSpec(
        { type: "video_generate", request: { ...request, generateAudio: false } },
        "apimart",
      ),
    ).toMatchObject({ adapterKind: "apimart-video", input: { generate_audio: false } });
    expect(
      compileGenerationExecutionSpec({ type: "video_generate", request }, "apimart"),
    ).toMatchObject({ adapterKind: "apimart-video", input: { generate_audio: true } });
  });

  it("compiles server-only private-avatar asset refs into the APIMart video body", () => {
    const spec = compileGenerationExecutionSpec(
      {
        type: "video_generate",
        request: {
          prompt: "Two people step into an orange photo booth",
          model: "seedance-2.0",
          aspectRatio: "9:16",
          duration: 4,
          generateAudio: false,
          referenceAssets: ["asset://asset-a", "asset://asset-b"],
          resolution: "480p",
          videoInputMode: "reference",
        },
      },
      "apimart",
    );

    expect(spec).toMatchObject({
      adapterKind: "apimart-video",
      input: {
        generate_audio: false,
        image_urls: ["asset://asset-a", "asset://asset-b"],
      },
    });
  });

  it("compiles tools and decomposition from validated source URLs", () => {
    expect(
      compileGenerationExecutionSpec(
        {
          type: "image_upscale",
          request: { imageData: "https://img.berryon.ai/input.webp", upscaleFactor: "x4" },
        },
        "fal",
      ),
    ).toMatchObject({
      adapterKind: "fal-tool-image",
      input: { image_url: "https://img.berryon.ai/input.webp", upscale_factor: 4 },
    });
    expect(
      compileGenerationExecutionSpec(
        {
          type: "image_upscale",
          request: {
            imageData: "https://img.berryon.ai/input.webp",
            upscaleFactor: "x2",
            engine: "nano-banana-3",
            targetResolution: "4K",
          },
        },
        "apimart",
      ),
    ).toEqual({
      version: 1,
      adapterKind: "apimart-image",
      endpoint: "v1/images/generations",
      input: {
        model: "gemini-nano-banana-3",
        task: "upscale",
        image_urls: ["https://img.berryon.ai/input.webp"],
        resolution: "4K",
      },
    });
    expect(
      compileGenerationExecutionSpec(
        {
          type: "image_background_remove",
          request: { imageData: "https://img.berryon.ai/input.png" },
        },
        "fal",
      ),
    ).toMatchObject({ adapterKind: "fal-tool-image", endpoint: "fal-ai/bria/background/remove" });
    expect(
      compileGenerationExecutionSpec(
        {
          type: "image_decompose",
          request: {
            imageUrl: "https://img.berryon.ai/input.webp",
            mode: "quality",
            prompt: "Split foreground bottle and studio backdrop",
          },
        },
        "apimart",
      ),
    ).toEqual({
      version: 1,
      adapterKind: "apimart-decompose",
      endpoint: "v1/images/generations",
      input: {
        model: "gemini-nano-banana-3",
        prompt: "Split foreground bottle and studio backdrop",
        image_urls: ["https://img.berryon.ai/input.webp"],
        layer_decomposition: true,
        resolution: "2K",
        output_format: "png",
      },
    });
    expect(
      compileGenerationExecutionSpec(
        {
          type: "image_decompose",
          request: {
            imageUrl: "https://img.berryon.ai/input.webp",
            model: "seedream-5-pro",
            mode: "quality",
          },
        },
        "apimart",
      ),
    ).toMatchObject({
      adapterKind: "apimart-decompose",
      input: {
        image_urls: ["https://img.berryon.ai/input.webp"],
        size: "2K",
        output_format: "jpeg",
      },
    });
    expect(
      compileGenerationExecutionSpec(
        {
          type: "image_decompose",
          request: {
            imageUrl: "https://img.berryon.ai/input.png",
            model: "bria-ad-delayer",
            textMode: "font",
          },
        },
        "fal",
      ),
    ).toMatchObject({ adapterKind: "fal-decompose", input: { text_mode: "font" } });
  });

  it("compiles expand with declared margins for media preparation to rescale", () => {
    expect(
      compileGenerationExecutionSpec(
        {
          type: "image_expand",
          request: {
            imageData: "https://img.berryon.ai/input.webp",
            sourceWidth: 100,
            sourceHeight: 100,
            targetWidth: 200,
            targetHeight: 100,
            offsetX: 0,
            offsetY: 0,
          },
        },
        "fal",
      ),
    ).toMatchObject({
      adapterKind: "fal-expand",
      endpoint: "fal-ai/flux-2-pro/outpaint",
      input: {
        image_url: "https://img.berryon.ai/input.webp",
        expand_left: 0,
        expand_right: 100,
        expand_top: 0,
        expand_bottom: 0,
        output_format: "jpeg",
      },
    });
  });

  it("compiles FLUX.3 Image Klein to the APIMart image generation body", () => {
    expect(
      compileGenerationExecutionSpec(
        {
          type: "image_generate",
          request: {
            prompt: "add a blue scarf",
            model: "flux-3-image-klein",
            aspectRatio: "1:1",
            imageSize: "1K",
            numberOfImages: 1,
            referenceImages: ["https://cdn.berryon.ai/fox.jpg"],
          },
        },
        "apimart",
      ),
    ).toEqual({
      version: 1,
      adapterKind: "apimart-image",
      endpoint: "v1/images/generations",
      input: {
        model: "flux-3-image-klein",
        prompt: "add a blue scarf",
        size: "1:1",
        resolution: "1k",
        n: 1,
        image_urls: ["https://cdn.berryon.ai/fox.jpg"],
      },
    });
  });

  it("keeps a compiled spec when retry billing updates its payload envelope", () => {
    const executionSpec = compileGenerationExecutionSpec(
      {
        type: "image_decompose",
        request: { imageUrl: "https://img.berryon.ai/input.webp", mode: "fast" },
      },
      "apimart",
    );

    expect(
      attachGenerationExecutionSpec(
        {
          operation: "decompose",
          metadata: { layerizeBilling: { complimentary: false, userChargeCap: 32 } },
          payload: { imageUrl: "https://img.berryon.ai/input.webp", mode: "fast" },
        },
        executionSpec,
      ),
    ).toMatchObject({ executionSpec, metadata: { layerizeBilling: { userChargeCap: 32 } } });
  });

  it("normalizes Midjourney prompt prefixes, malformed weights, and conflicting flags before APIMart submission", () => {
    expect(
      compileGenerationExecutionSpec(
        {
          type: "image_generate",
          request: {
            prompt:
              "/imagine prompt: Moody neon street --::2 --niji 6 --style raw --ar 2:3 --iw 0.8 --oref character --ow 150 --s 250 --v 7 --no watermark",
            negativePrompt: "blurry",
            model: "midjourney-v8.2",
            aspectRatio: "16:9",
            imageSize: "2K",
            numberOfImages: 4,
            referenceImages: ["https://img.berryon.ai/ref.webp"],
            midjourneyOptions: { hd: true, raw: false, referenceStrength: 1 },
          },
        },
        "apimart",
      ),
    ).toEqual({
      version: 1,
      adapterKind: "apimart-midjourney",
      endpoint: "v1/midjourney/generations",
      input: {
        prompt: "Moody neon street::2 --s 250",
        negative_prompt: "blurry, watermark",
        size: "16:9",
        version: "8.2",
        speed: "fast",
        image_urls: ["https://img.berryon.ai/ref.webp"],
        iw: 1,
        hd: true,
        raw: true,
      },
    });
  });

  it("compiles image_vectorize to fal Recraft vectorize tool spec", () => {
    expect(
      compileGenerationExecutionSpec(
        {
          type: "image_vectorize",
          request: { imageData: "https://img.berryon.ai/badge.png" },
        },
        "fal",
      ),
    ).toEqual({
      version: 1,
      adapterKind: "fal-tool-image",
      endpoint: "fal-ai/recraft/vectorize",
      input: { image_url: "https://img.berryon.ai/badge.png" },
    });
  });
});

it.each([
  ["flux-3.1-image", "quality"],
  ["flux-3.1-image-fast", "fast"],
] as const)("preserves %s mode in the immutable upstream request", (model, mode) => {
  expect(
    compileGenerationExecutionSpec(
      {
        type: "image_generate",
        request: {
          model,
          prompt: "blue scarf",
          imageSize: "4K",
          aspectRatio: "auto",
          numberOfImages: 1,
          referenceImages: ["https://cdn.berryon.ai/fox.jpg"],
        },
      },
      "apimart",
    ),
  ).toMatchObject({
    adapterKind: "apimart-image",
    input: {
      model: "flux-3.1-image",
      mode,
      resolution: "16MP",
      aspect_ratio: "match_first_image",
      output_format: "jpeg",
    },
  });
});
