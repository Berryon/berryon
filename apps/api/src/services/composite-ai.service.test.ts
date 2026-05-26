import { describe, expect, it } from "vitest";
import type { EditVideoParams } from "../lib/gemini-ai";
import { MockGeminiAIService } from "../test/mocks";
import { CompositeAIService } from "./composite-ai.service";

describe("CompositeAIService", () => {
  it("routes Nano Banana 2 image generation to APIMart when registered there", async () => {
    const vertex = new MockGeminiAIService();
    const fal = new MockGeminiAIService();
    const apimart = new MockGeminiAIService();
    const service = new CompositeAIService(vertex, fal, apimart);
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
    expect(vertex.getGenerateCalls()).toEqual([]);
  });

  it("routes APIMart-registered image models to APIMart", async () => {
    const vertex = new MockGeminiAIService();
    const fal = new MockGeminiAIService();
    const apimart = new MockGeminiAIService();
    const service = new CompositeAIService(vertex, fal, apimart);

    for (const model of [
      "nano-banana-pro",
      "seedream-4.5",
      "seedream-5-lite",
      "flux-2-pro",
      "gpt-image-1.5",
      "gpt-image-2",
    ] as const) {
      await service.generateImages({
        prompt: "A studio product photo",
        model,
        aspectRatio: "1:1",
        imageSize: model === "seedream-4.5" || model === "seedream-5-lite" ? "2K" : "1K",
        numberOfImages: 1,
        ...(model === "gpt-image-1.5" || model === "gpt-image-2" ? { quality: "medium" } : {}),
        ...(model === "gpt-image-2" ? { width: 1024, height: 1024 } : {}),
      });
    }

    expect(apimart.getGenerateCalls()).toHaveLength(6);
    expect(fal.getGenerateCalls()).toEqual([]);
    expect(vertex.getGenerateCalls()).toEqual([]);
  });

  it("routes Seedream 4.5 text-only multi-image generation to fal.ai", async () => {
    const vertex = new MockGeminiAIService();
    const fal = new MockGeminiAIService();
    const apimart = new MockGeminiAIService();
    const service = new CompositeAIService(vertex, fal, apimart);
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
    expect(vertex.getGenerateCalls()).toEqual([]);
  });

  it("routes Seedream 4.5 text-only multi-image single-result calls to fal.ai", async () => {
    const vertex = new MockGeminiAIService();
    const fal = new MockGeminiAIService();
    const apimart = new MockGeminiAIService();
    const service = new CompositeAIService(vertex, fal, apimart);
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
    expect(vertex.getGenerateCalls()).toEqual([]);
  });

  it("does not silently fall back to APIMart when Seedream 4.5 text-only multi-image needs unconfigured fal.ai", async () => {
    const vertex = new MockGeminiAIService();
    const fal = new MockGeminiAIService();
    const apimart = new MockGeminiAIService();
    fal.setConfigured(false);
    const service = new CompositeAIService(vertex, fal, apimart);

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
    expect(vertex.getGenerateCalls()).toEqual([]);
  });

  it("keeps Seedream 4.5 single-image text-only generation on APIMart", async () => {
    const vertex = new MockGeminiAIService();
    const fal = new MockGeminiAIService();
    const apimart = new MockGeminiAIService();
    const service = new CompositeAIService(vertex, fal, apimart);
    const params = {
      prompt: "A studio product photo",
      model: "seedream-4.5",
      aspectRatio: "1:1",
      imageSize: "2K" as const,
      numberOfImages: 1,
    };

    await service.generateImages(params);

    expect(apimart.getGenerateCalls()).toEqual([params]);
    expect(fal.getGenerateCalls()).toEqual([]);
    expect(vertex.getGenerateCalls()).toEqual([]);
  });

  it("keeps Seedream 4.5 reference-image multi-image generation on APIMart", async () => {
    const vertex = new MockGeminiAIService();
    const fal = new MockGeminiAIService();
    const apimart = new MockGeminiAIService();
    const service = new CompositeAIService(vertex, fal, apimart);
    const params = {
      prompt: "Generate two variations from this reference",
      model: "seedream-4.5",
      aspectRatio: "1:1",
      imageSize: "2K" as const,
      numberOfImages: 2,
      referenceImages: ["data:image/png;base64,aW1hZ2U="],
    };

    await service.generateImages(params);

    expect(apimart.getGenerateCalls()).toEqual([params]);
    expect(fal.getGenerateCalls()).toEqual([]);
    expect(vertex.getGenerateCalls()).toEqual([]);
  });

  it("keeps Seedream 5 Lite text-only multi-image generation on APIMart", async () => {
    const vertex = new MockGeminiAIService();
    const fal = new MockGeminiAIService();
    const apimart = new MockGeminiAIService();
    const service = new CompositeAIService(vertex, fal, apimart);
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
    expect(vertex.getGenerateCalls()).toEqual([]);
  });

  it("estimates Seedream 4.5 text-only multi-image credits through the same fal.ai routing decision", () => {
    const vertex = new MockGeminiAIService();
    const fal = new MockGeminiAIService();
    const apimart = new MockGeminiAIService();
    fal.estimateCredits = () => 321;
    apimart.estimateCredits = () => 654;
    const service = new CompositeAIService(vertex, fal, apimart);

    expect(
      service.estimateCredits({
        prompt: "Three product angles",
        model: "seedream-4.5",
        aspectRatio: "1:1",
        imageSize: "2K",
        numberOfImages: 3,
      }),
    ).toBe(321);
  });

  it("keeps unknown image models fail-closed instead of falling back", async () => {
    const vertex = new MockGeminiAIService();
    const fal = new MockGeminiAIService();
    const apimart = new MockGeminiAIService();
    const service = new CompositeAIService(vertex, fal, apimart);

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
    expect(vertex.getGenerateCalls()).toEqual([]);
  });

  it("routes APIMart-registered video models to APIMart", async () => {
    const vertex = new MockGeminiAIService();
    const fal = new MockGeminiAIService();
    const apimart = new MockGeminiAIService();
    const service = new CompositeAIService(vertex, fal, apimart);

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
    expect(vertex.getVideoCalls()).toEqual([]);
  });

  it("routes video edits to APIMart Happy Horse by default", async () => {
    const vertex = new MockGeminiAIService();
    const fal = new MockGeminiAIService();
    const apimart = new MockGeminiAIService();
    const service = new CompositeAIService(vertex, fal, apimart);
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
    expect(vertex.getEditVideoCalls()).toEqual([]);
  });
});
