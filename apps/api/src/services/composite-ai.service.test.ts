import { setActivePricingTariffs } from "@repo/shared";
import { afterEach, describe, expect, it } from "vitest";
import type { EditVideoParams } from "../lib/generation-types";
import { runWithUserMediaByok } from "../lib/media-byok-context";
import { MockAIService } from "../test/mocks";
import { CompositeAIService } from "./composite-ai.service";

const originalSelfHostMode = process.env.SELF_HOST_MODE;

function createSelfHostMockService(supportedModels: ReadonlySet<string>, configured = true) {
  const service = new MockAIService();
  service.setConfigured(configured);
  service.canExecuteModel = (modelId: string) =>
    service.isConfigured() && supportedModels.has(modelId);
  return service;
}

describe("CompositeAIService", () => {
  it("routes Nano Banana 2 image generation to APIMart when registered there", async () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    const service = new CompositeAIService(fal, apimart);
    const params = {
      prompt: "A studio product photo",
      model: "nano-banana-2",
      aspectRatio: "1:1",
      imageSize: "1K" as const,
      numberOfImages: 1,
    };

    await service.generateImages(params);

    expect(apimart.getGenerateCalls()).toEqual([params]);
    expect(fal.getGenerateCalls()).toEqual([]);
  });

  it("routes APIMart-registered image models to APIMart", async () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    const service = new CompositeAIService(fal, apimart);

    const models = [
      "nano-banana-pro",
      "seedream-5-lite",
      "flux-2-pro",
      "muse-image-2",
      "flux-3.1-image",
      "flux-3.1-image-fast",
      "flux-3-image-klein",
      "gpt-image-1.5",
      "gpt-image-2",
    ] as const;
    for (const model of models) {
      await service.generateImages({
        prompt: "A studio product photo",
        model,
        aspectRatio: "1:1",
        imageSize: model === "seedream-5-lite" ? "2K" : "1K",
        numberOfImages: 1,
        ...(model === "gpt-image-1.5" || model === "gpt-image-2" ? { quality: "medium" } : {}),
        ...(model === "gpt-image-2" ? { width: 1024, height: 1024 } : {}),
      });
    }

    expect(apimart.getGenerateCalls().map((call) => call.model)).toEqual(models);
    expect(fal.getGenerateCalls()).toEqual([]);
  });

  it("routes Seedream 4.5 text-only multi-image generation to fal.ai", async () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    const service = new CompositeAIService(fal, apimart);
    const params = {
      prompt: "Three product angles",
      model: "seedream-4.5",
      aspectRatio: "1:1",
      imageSize: "2K" as const,
      numberOfImages: 3,
    };

    await service.generateImages(params);

    expect(fal.getGenerateCalls()).toEqual([params]);
    expect(apimart.getGenerateCalls()).toEqual([]);
  });

  it("routes Seedream 4.5 text-only multi-image single-result calls to fal.ai", async () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    const service = new CompositeAIService(fal, apimart);
    const params = {
      prompt: "Two product angles",
      model: "seedream-4.5",
      aspectRatio: "1:1",
      imageSize: "2K" as const,
      numberOfImages: 2,
    };

    await service.generateImage(params);

    expect(fal.getGenerateCalls()).toEqual([params]);
    expect(apimart.getGenerateCalls()).toEqual([]);
  });

  it("does not silently fall back to APIMart when Seedream 4.5 needs unconfigured fal.ai", async () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    fal.setConfigured(false);
    const service = new CompositeAIService(fal, apimart);

    await expect(
      service.generateImages({
        prompt: "Two product angles",
        model: "seedream-4.5",
        aspectRatio: "1:1",
        imageSize: "2K",
        numberOfImages: 2,
      }),
    ).rejects.toThrow('Model "seedream-4.5" request requires fal.ai');

    expect(apimart.getGenerateCalls()).toEqual([]);
  });

  it("routes Seedream 4.5 single-image text-only generation to fal.ai", async () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    const service = new CompositeAIService(fal, apimart);
    const params = {
      prompt: "A studio product photo",
      model: "seedream-4.5",
      aspectRatio: "1:1",
      imageSize: "2K" as const,
      numberOfImages: 1,
    };

    await service.generateImages(params);

    expect(fal.getGenerateCalls()).toEqual([params]);
    expect(apimart.getGenerateCalls()).toEqual([]);
  });

  it("routes Seedream 4.5 reference-image multi-image generation to fal.ai", async () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    const service = new CompositeAIService(fal, apimart);
    const params = {
      prompt: "Generate two variations from this reference",
      model: "seedream-4.5",
      aspectRatio: "1:1",
      imageSize: "2K" as const,
      numberOfImages: 2,
      referenceImages: ["data:image/png;base64,aW1hZ2U="],
    };

    await service.generateImages(params);

    expect(fal.getGenerateCalls()).toEqual([params]);
    expect(apimart.getGenerateCalls()).toEqual([]);
  });

  it("keeps Seedream 5 Lite text-only multi-image generation on APIMart", async () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    const service = new CompositeAIService(fal, apimart);
    const params = {
      prompt: "Three product angles",
      model: "seedream-5-lite",
      aspectRatio: "1:1",
      imageSize: "2K" as const,
      numberOfImages: 3,
    };

    await service.generateImages(params);

    expect(apimart.getGenerateCalls()).toEqual([params]);
    expect(fal.getGenerateCalls()).toEqual([]);
  });

  it("routes production layer decomposition to APIMart and keeps Qwen lab on fal.ai", async () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    const service = new CompositeAIService(fal, apimart);

    await service.decomposeImage({
      imageUrl: "https://img.berryon.ai/source.png",
      mode: "fast",
    });
    await service.decomposeImage({
      imageUrl: "https://img.berryon.ai/source.png",
      mode: "quality",
      strategy: "qwen-layered",
    });

    expect(apimart.getDecomposeCalls()).toEqual([
      { imageUrl: "https://img.berryon.ai/source.png", mode: "fast" },
    ]);
    expect(fal.getDecomposeCalls()).toEqual([
      {
        imageUrl: "https://img.berryon.ai/source.png",
        mode: "quality",
        strategy: "qwen-layered",
      },
    ]);
  });

  it("estimates Seedream 4.5 credits through the same fal.ai routing decision", () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    fal.estimateMicroUsd = () => 321;
    apimart.estimateMicroUsd = () => 654;
    const service = new CompositeAIService(fal, apimart);

    expect(
      service.estimateMicroUsd({
        prompt: "Three product angles",
        model: "seedream-4.5",
        aspectRatio: "1:1",
        imageSize: "2K",
        numberOfImages: 3,
      }),
    ).toBe(321);
  });

  it("keeps unknown image models fail-closed instead of falling back", async () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    const service = new CompositeAIService(fal, apimart);

    await expect(
      service.generateImages({
        prompt: "A studio product photo",
        model: "unknown-model",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
      }),
    ).rejects.toThrow('Unknown model ID "unknown-model"');

    expect(apimart.getGenerateCalls()).toEqual([]);
    expect(fal.getGenerateCalls()).toEqual([]);
  });

  it("routes APIMart-registered video models to APIMart", async () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    const service = new CompositeAIService(fal, apimart);

    for (const model of [
      "veo-3.1-fast-generate-preview",
      "veo-3.1-generate-preview",
      "kling-v3-pro",
      "seedance-v1.5-pro",
      "seedance-2.0",
      "seedance-2.0-fast",
      "happy-horse",
    ] as const) {
      await service.generateVideo({
        prompt: "A cinematic video",
        model,
        aspectRatio: "16:9",
        duration: model.startsWith("veo") ? 4 : 5,
        ...(model === "seedance-2.0" || model === "seedance-2.0-fast"
          ? { resolution: "720p" as const }
          : {}),
      });
    }

    expect(apimart.getVideoCalls()).toHaveLength(7);
    expect(fal.getVideoCalls()).toEqual([]);
  });

  it("routes pinned catalog video specs to APIMart without a process catalog", async () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    const service = new CompositeAIService(fal, apimart);
    const executionSpec = {
      version: 1 as const,
      adapterKind: "apimart-video" as const,
      endpoint: "v1/videos/generations",
      input: {
        model: "seedance-3.0",
        prompt: "A cinematic video",
        duration: 8,
        size: "16:9",
        resolution: "480p",
        generate_audio: true,
      },
    };
    const params = {
      prompt: "A cinematic video",
      model: "catalog-seedance-3.0",
      aspectRatio: "16:9",
      duration: 8,
      resolution: "480p" as const,
      executionSpec,
    };
    setActivePricingTariffs(null);
    await service.generateVideo(params);
    expect(apimart.getVideoCalls()).toEqual([params]);
    expect(fal.getVideoCalls()).toEqual([]);
  });

  it("routes video edits to APIMart Happy Horse by default", async () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    const service = new CompositeAIService(fal, apimart);
    const params = {
      projectId: "00000000-0000-4000-8000-000000000000",
      prompt: "Add cinematic motion blur",
      videoUrl: "https://example.com/input.mp4",
      inputDuration: 5,
      inputWidth: 1280,
      inputHeight: 720,
      resolution: "720p" as const,
    } as EditVideoParams;

    await service.editVideo(params);

    expect(apimart.getEditVideoCalls()).toEqual([params]);
    expect(fal.getEditVideoCalls()).toEqual([]);
  });
});

it("routes Inpaint to APIMart without fal and never falls back when APIMart is absent", async () => {
  const fal = new MockAIService();
  const apimart = new MockAIService();
  const params = {
    prompt: "red hat",
    imageData: "https://img.berryon.ai/source.png",
    maskData: "https://img.berryon.ai/alpha.png",
  };
  await new CompositeAIService(null, apimart).inpaintImage(params);
  expect(apimart.getInpaintCalls()).toEqual([params]);
  await expect(new CompositeAIService(fal, null).inpaintImage(params)).rejects.toThrow(
    "APIMART_API_KEY",
  );
  expect(fal.getInpaintCalls()).toEqual([]);
});

it("routes Nano Banana 3 upscale to APIMart while keeping SeedVR upscale on fal", async () => {
  const fal = new MockAIService();
  const apimart = new MockAIService();
  const service = new CompositeAIService(fal, apimart);

  await service.upscaleImage({
    imageData: "https://img.berryon.ai/source.png",
    upscaleFactor: "x2",
  });
  await service.upscaleImage({
    imageData: "https://img.berryon.ai/source.png",
    upscaleFactor: "x2",
    engine: "nano-banana-3",
    targetResolution: "4K",
  });

  expect(fal.getUpscaleCalls()).toHaveLength(1);
  expect(apimart.getUpscaleCalls()).toHaveLength(1);
  expect(apimart.getUpscaleCalls()[0]).toMatchObject({
    engine: "nano-banana-3",
    targetResolution: "4K",
  });
});

describe("CompositeAIService Self-Host routing", () => {
  const apimartCapableModels = new Set([
    "nano-banana-2",
    "gpt-image-2.6-flare",
    "midjourney-v8.2",
    "kling-v3-pro",
    "seedance-2.0",
  ]);
  const falCapableModels = new Set([
    "nano-banana-2",
    "seedream-4.5",
    "gpt-image-2.6-flare",
    "kling-v3-pro",
    "seedance-2.0",
  ]);

  afterEach(() => {
    if (originalSelfHostMode === undefined) {
      delete process.env.SELF_HOST_MODE;
    } else {
      process.env.SELF_HOST_MODE = originalSelfHostMode;
    }
  });

  it("keeps queued jobs on the provider checked at submission even if credentials change", async () => {
    process.env.SELF_HOST_MODE = "true";
    const fal = createSelfHostMockService(falCapableModels);
    const apimart = createSelfHostMockService(apimartCapableModels);
    const service = new CompositeAIService(fal, apimart);
    const params = { model: "nano-banana-2", prompt: "A red hat" };
    await runWithUserMediaByok({ taskProvider: "fal" }, async () => {
      await service.generateImages(params);
      fal.setConfigured(false);
      await expect(service.generateImages(params)).rejects.toThrow("Queued provider fal");
    });
    expect(fal.getGenerateCalls()).toHaveLength(1);
    expect(apimart.getGenerateCalls()).toHaveLength(0);
  });

  it("keeps dedicated image tools on APIMart with a personal fal key", async () => {
    process.env.SELF_HOST_MODE = "true";
    const fal = new MockAIService();
    const apimart = new MockAIService();
    const service = new CompositeAIService(fal, apimart);
    await runWithUserMediaByok({ falApiKey: "personal-fal" }, async () => {
      await service.inpaintImage({ prompt: "A red hat", imageData: "source", maskData: "mask" });
      await service.upscaleImage({
        engine: "nano-banana-3",
        imageData: "source",
        upscaleFactor: "x2",
      });
    });
    expect(apimart.getInpaintCalls()).toHaveLength(1);
    expect(apimart.getUpscaleCalls()).toHaveLength(1);
    expect(fal.getInpaintCalls()).toHaveLength(0);
    expect(fal.getUpscaleCalls()).toHaveLength(0);
  });

  it("routes APIMart-capable models (including fal-registered ones) to APIMart when APIMart-only", async () => {
    process.env.SELF_HOST_MODE = "true";
    const fal = createSelfHostMockService(falCapableModels, false);
    const apimart = createSelfHostMockService(apimartCapableModels, true);
    const service = new CompositeAIService(fal, apimart);

    expect(service.canExecuteModel("gpt-image-2.6-flare")).toBe(true);
    expect(service.canExecuteModel("kling-v3-pro")).toBe(true);
    expect(service.canExecuteModel("seedream-4.5")).toBe(false);

    await service.generateImages({
      prompt: "A studio product photo",
      model: "gpt-image-2.6-flare",
      aspectRatio: "1:1",
      imageSize: "1K",
      numberOfImages: 1,
    });
    await service.generateVideo({
      prompt: "A cinematic video",
      model: "kling-v3-pro",
      aspectRatio: "16:9",
      duration: 5,
    });

    expect(apimart.getGenerateCalls()).toHaveLength(1);
    expect(apimart.getVideoCalls()).toHaveLength(1);
    expect(fal.getGenerateCalls()).toEqual([]);
    expect(fal.getVideoCalls()).toEqual([]);

    await expect(
      service.generateImages({
        prompt: "Seedream test",
        model: "seedream-4.5",
        aspectRatio: "1:1",
        imageSize: "2K",
        numberOfImages: 1,
      }),
    ).rejects.toThrow('Model "seedream-4.5" requires fal.ai');
  });

  it("routes fal-capable models (including APIMart-registered ones) to fal.ai when fal-only", async () => {
    process.env.SELF_HOST_MODE = "true";
    const fal = createSelfHostMockService(falCapableModels, true);
    const apimart = createSelfHostMockService(apimartCapableModels, false);
    const service = new CompositeAIService(fal, apimart);

    expect(service.canExecuteModel("nano-banana-2")).toBe(true);
    expect(service.canExecuteModel("kling-v3-pro")).toBe(true);
    expect(service.canExecuteModel("seedream-4.5")).toBe(true);
    expect(service.canExecuteModel("midjourney-v8.2")).toBe(false);

    await service.generateImages({
      prompt: "A studio product photo",
      model: "nano-banana-2",
      aspectRatio: "1:1",
      imageSize: "1K",
      numberOfImages: 1,
    });
    await service.generateImages({
      prompt: "A Seedream product photo",
      model: "seedream-4.5",
      aspectRatio: "1:1",
      imageSize: "2K",
      numberOfImages: 1,
    });
    await service.generateVideo({
      prompt: "A cinematic video",
      model: "kling-v3-pro",
      aspectRatio: "16:9",
      duration: 5,
    });

    expect(fal.getGenerateCalls()).toHaveLength(2);
    expect(fal.getVideoCalls()).toHaveLength(1);
    expect(apimart.getGenerateCalls()).toEqual([]);
    expect(apimart.getVideoCalls()).toEqual([]);

    await expect(
      service.generateImages({
        prompt: "Midjourney only",
        model: "midjourney-v8.2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 4,
      }),
    ).rejects.toThrow('Model "midjourney-v8.2" requires APIMart');
  });

  it("prefers APIMart when both providers are configured and falls back to fal.ai for Seedream 4.5", async () => {
    process.env.SELF_HOST_MODE = "true";
    const fal = createSelfHostMockService(falCapableModels, true);
    const apimart = createSelfHostMockService(apimartCapableModels, true);
    const service = new CompositeAIService(fal, apimart);

    await service.generateImages({
      prompt: "A studio product photo",
      model: "nano-banana-2",
      aspectRatio: "1:1",
      imageSize: "1K",
      numberOfImages: 1,
    });
    await service.generateVideo({
      prompt: "A cinematic video",
      model: "kling-v3-pro",
      aspectRatio: "16:9",
      duration: 5,
    });
    await service.generateImages({
      prompt: "Seedream fallback",
      model: "seedream-4.5",
      aspectRatio: "1:1",
      imageSize: "2K",
      numberOfImages: 1,
    });

    expect(apimart.getGenerateCalls().map((call) => call.model)).toEqual(["nano-banana-2"]);
    expect(apimart.getVideoCalls().map((call) => call.model)).toEqual(["kling-v3-pro"]);
    expect(fal.getGenerateCalls().map((call) => call.model)).toEqual(["seedream-4.5"]);
    expect(fal.getVideoCalls()).toEqual([]);

    expect(service.canExecuteModel("unknown-model")).toBe(false);
    await expect(
      service.generateImages({
        prompt: "Unknown",
        model: "unknown-model",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
      }),
    ).rejects.toThrow('Unknown model ID "unknown-model"');
  });

  it("routes Recraft vectorizeImage to fal.ai", async () => {
    const fal = new MockAIService();
    const apimart = new MockAIService();
    const service = new CompositeAIService(fal, apimart);

    const res = await service.vectorizeImage({ imageData: "https://img.berryon.ai/logo.png" });
    expect(res.mimeType).toBe("image/svg+xml");
    expect(fal.getVectorizeCalls()).toEqual([{ imageData: "https://img.berryon.ai/logo.png" }]);
    expect(apimart.getVectorizeCalls()).toEqual([]);
  });
});
