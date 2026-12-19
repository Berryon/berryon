import { describe, expect, it } from "vitest";
import {
  buildRequestPayload,
  getMicroUsdToReserve,
  getProviderModel,
} from "./generation-task-pricing";
import { prepareStoredGenerationTaskSubmission } from "./generation-task-resubmission";

describe("generation task pricing payload helpers", () => {
  it("reserves the Nano Banana 2.1 quote including its persisted references", async () => {
    const request = {
      prompt: "preserve the product label",
      model: "nano-banana-2.1" as const,
      aspectRatio: "1:1" as const,
      imageSize: "2K" as const,
      numberOfImages: 1,
      referenceImages: ["https://img.berryon.ai/source.webp", "https://img.berryon.ai/detail.webp"],
    };
    await expect(getMicroUsdToReserve({ type: "image_generate", request })).resolves.toBe(100_800);
    expect(buildRequestPayload({ type: "image_generate", request })).toMatchObject({
      operation: "generate",
      payload: { referenceImages: request.referenceImages },
    });
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: {
          type: "image_generate",
          providerModel: request.model,
          requestPayload: buildRequestPayload({ type: "image_generate", request }),
        },
        aiService: { canExecuteModel: () => true },
      }),
    ).resolves.toMatchObject({
      provider: "fal",
      microUsdToReserve: 100_800,
      quote: { microUsd: 100_800 },
      pricingVersion: expect.stringMatching(/^[a-f0-9]{16}$/),
    });
  });
  it("reserves the animated GIF price and persists the GIF output options", async () => {
    const request = {
      prompt: "a looping paper boat",
      model: "gpt-image-2.6-flare" as const,
      aspectRatio: "1:1" as const,
      imageSize: "1K" as const,
      numberOfImages: 1,
      quality: "medium" as const,
      width: 640,
      height: 640,
      outputFormat: "gif" as const,
      frameCount: 16,
      frameDurationMs: 100,
    };
    await expect(getMicroUsdToReserve({ type: "image_generate", request })).resolves.toBe(83_760);
    const requestPayload = buildRequestPayload({ type: "image_generate", request });
    expect(requestPayload).toMatchObject({
      operation: "generate",
      payload: { frameCount: 16, frameDurationMs: 100, outputFormat: "gif" },
    });
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: {
          type: "image_generate",
          providerModel: request.model,
          requestPayload,
        },
        aiService: { canExecuteModel: () => true },
      }),
    ).resolves.toMatchObject({
      provider: "apimart",
      microUsdToReserve: 83_760,
      quote: { microUsd: 83_760 },
      pricingVersion: expect.stringMatching(/^[a-f0-9]{16}$/),
    });
  });

  it.each(["jpg", "png", "webp"])(
    "preserves ordinary APIMart %s references without preparation",
    (format) => {
      const request = {
        prompt: "edit reference",
        model: "gpt-image-2" as const,
        aspectRatio: "1:1" as const,
        imageSize: "1K" as const,
        numberOfImages: 1,
      };
      expect(buildRequestPayload({ type: "image_generate", request })).not.toHaveProperty(
        "inputPreparation",
      );
      const payload = buildRequestPayload({
        type: "image_generate",
        request: { ...request, referenceImages: [`https://img.berryon.ai/source.${format}`] },
      });
      expect(payload).not.toHaveProperty("inputPreparation");
      expect(payload).toMatchObject({
        payload: { referenceImages: [`https://img.berryon.ai/source.${format}`] },
      });
    },
  );
  it("reserves the 7-layer Nano Banana 3 price by default and keeps Seedream explicit", async () => {
    // NB3 2K default: 7 * ($0.0504 + $0.0036) * 1.2 = 453_600 micro-USD
    await expect(
      getMicroUsdToReserve({
        type: "image_decompose",
        request: {
          projectId: "11111111-1111-4111-8111-111111111111",
          imageUrl: "https://img.berryon.ai/source.png",
        },
      }),
    ).resolves.toBe(453_600);

    // NB3 fast (1K): 7 * ($0.0336 + $0.0036) * 1.2 = 312_480 micro-USD
    await expect(
      getMicroUsdToReserve({
        type: "image_decompose",
        request: {
          projectId: "11111111-1111-4111-8111-111111111111",
          imageUrl: "https://img.berryon.ai/source.png",
          mode: "fast",
        },
      }),
    ).resolves.toBe(312_480);

    // Explicit Seedream 5 Pro preserves its 17-layer quote
    await expect(
      getMicroUsdToReserve({
        type: "image_decompose",
        request: {
          projectId: "11111111-1111-4111-8111-111111111111",
          imageUrl: "https://img.berryon.ai/source.png",
          model: "seedream-5-pro",
        },
      }),
    ).resolves.toBe(688_500);
  });

  it("prices Bria per request and persists the selected decompose model", async () => {
    const input = {
      type: "image_decompose" as const,
      request: {
        imageUrl: "https://img.berryon.ai/source.png",
        model: "bria-ad-delayer" as const,
        textMode: "font" as const,
      },
    };

    await expect(getMicroUsdToReserve(input)).resolves.toBe(360_000);
    expect(getProviderModel(input)).toBe("bria-ad-delayer");
    expect(buildRequestPayload(input)).toMatchObject({
      operation: "decompose",
      inputPreparation: "media-v1",
      payload: { model: "bria-ad-delayer", textMode: "font" },
    });
  });

  it("defaults omitted decompose models to Nano Banana 3", () => {
    const input = {
      type: "image_decompose" as const,
      request: { imageUrl: "https://img.berryon.ai/source.png" },
    };

    expect(getProviderModel(input)).toBe("nano-banana-3");
    expect(buildRequestPayload(input)).toMatchObject({
      payload: { model: "nano-banana-3" },
    });
  });

  it("prices and configures Nano Banana 3 upscale while keeping SeedVR default", async () => {
    const nb3Input = {
      type: "image_upscale" as const,
      request: {
        imageData: "https://img.berryon.ai/source.png",
        upscaleFactor: "x2" as const,
        engine: "nano-banana-3" as const,
        targetResolution: "4K" as const,
      },
    };

    expect(getProviderModel(nb3Input)).toBe("nano-banana-3");
    // 4K ($0.1134) + 1 ref ($0.0017) = $0.1151 * 1.2 = 138_120 micro-USD
    await expect(getMicroUsdToReserve(nb3Input)).resolves.toBe(138_120);
    expect(buildRequestPayload(nb3Input)).toMatchObject({
      operation: "upscale",
      inputPreparation: "media-v1",
      payload: { engine: "nano-banana-3", targetResolution: "4K" },
    });

    expect(
      getProviderModel({
        type: "image_upscale",
        request: {
          imageData: "https://img.berryon.ai/source.png",
          upscaleFactor: "x2",
        },
      }),
    ).toBe("fal-ai/seedvr/upscale/image");
  });

  it("reserves one fixed four-image Midjourney task even when the client requests one", async () => {
    await expect(
      getMicroUsdToReserve({
        type: "image_generate",
        request: {
          prompt: "fashion campaign",
          model: "midjourney-v8.2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
      }),
    ).resolves.toBe(82_560);
  });

  it("stores the provider output count for fixed-output Midjourney requests", () => {
    expect(
      buildRequestPayload({
        type: "image_generate",
        request: {
          prompt: "fashion campaign",
          model: "midjourney-v8.2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
      }),
    ).toMatchObject({
      operation: "generate",
      payload: {
        numberOfImages: 4,
      },
    });
  });

  it("preserves marketing metadata on fixed-operation task payloads", () => {
    expect(
      buildRequestPayload({
        type: "image_upscale",
        metadata: {
          marketingTool: {
            toolSlug: "ai-image-upscaler",
            promptSlug: "upscale-product-photo",
          },
        },
        request: {
          imageData: "data:image/png;base64,abc123",
          upscaleFactor: "x2",
        },
      }),
    ).toEqual({
      operation: "upscale",
      metadata: {
        marketingTool: {
          toolSlug: "ai-image-upscaler",
          promptSlug: "upscale-product-photo",
        },
      },
      payload: {
        imageData: "data:image/png;base64,abc123",
        upscaleFactor: "x2",
      },
    });

    expect(
      buildRequestPayload({
        type: "image_background_remove",
        metadata: {
          marketingTool: {
            toolSlug: "ai-background-remover",
          },
        },
        request: {
          imageData: "data:image/png;base64,abc123",
        },
      }),
    ).toEqual({
      operation: "bg_remove",
      metadata: {
        marketingTool: {
          toolSlug: "ai-background-remover",
        },
      },
      payload: {
        imageData: "data:image/png;base64,abc123",
      },
    });
  });
});
