import { describe, expect, it } from "vitest";
import {
  buildRequestPayload,
  getCreditsToReserve,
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
      referenceImages: [
        "https://img.berryon.art/source.webp",
        "https://img.berryon.art/detail.webp",
      ],
    };
    await expect(getCreditsToReserve({ type: "image_generate", request })).resolves.toBe(16);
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
        effectiveTier: "pro",
      }),
    ).resolves.toEqual({ provider: "fal", creditsToReserve: 16 });
  });
  it("reserves animated GIF credits and persists the GIF output options", async () => {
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
    await expect(getCreditsToReserve({ type: "image_generate", request })).resolves.toBe(12);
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
        effectiveTier: "pro",
      }),
    ).resolves.toEqual({ provider: "fal", creditsToReserve: 12 });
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
        request: { ...request, referenceImages: [`https://img.berryon.art/source.${format}`] },
      });
      expect(payload).not.toHaveProperty("inputPreparation");
      expect(payload).toMatchObject({
        payload: { referenceImages: [`https://img.berryon.art/source.${format}`] },
      });
    },
  );
  it("caps the user reservation for automatic layerize at 32 credits", async () => {
    await expect(
      getCreditsToReserve({
        type: "image_decompose",
        request: {
          projectId: "11111111-1111-4111-8111-111111111111",
          imageUrl: "https://img.berryon.art/source.png",
        },
      }),
    ).resolves.toBe(32);
  });

  it("prices Bria per request and persists the selected decompose model", async () => {
    const input = {
      type: "image_decompose" as const,
      request: {
        imageUrl: "https://img.berryon.art/source.png",
        model: "bria-ad-delayer" as const,
        textMode: "font" as const,
      },
    };

    await expect(getCreditsToReserve(input)).resolves.toBe(40);
    expect(getProviderModel(input)).toBe("bria-ad-delayer");
    expect(buildRequestPayload(input)).toMatchObject({
      operation: "decompose",
      inputPreparation: "media-v1",
      payload: { model: "bria-ad-delayer", textMode: "font" },
    });
  });

  it("keeps missing decompose models backward-compatible with Seedream", () => {
    const input = {
      type: "image_decompose" as const,
      request: { imageUrl: "https://img.berryon.art/source.png" },
    };

    expect(getProviderModel(input)).toBe("seedream-5-pro");
    expect(buildRequestPayload(input)).toMatchObject({
      payload: { model: "seedream-5-pro" },
    });
  });

  it("reserves one fixed four-image Midjourney task even when the client requests one", async () => {
    await expect(
      getCreditsToReserve({
        type: "image_generate",
        request: {
          prompt: "fashion campaign",
          model: "midjourney-v8.2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
      }),
    ).resolves.toBe(8);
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
