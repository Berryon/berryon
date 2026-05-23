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
