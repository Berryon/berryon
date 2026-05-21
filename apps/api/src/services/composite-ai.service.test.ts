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

  it("routes video edits to Happy Horse by default", async () => {
    const vertex = new MockGeminiAIService();
    const fal = new MockGeminiAIService();
    const service = new CompositeAIService(vertex, fal, null);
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

    expect(fal.getEditVideoCalls()).toEqual([params]);
    expect(vertex.getEditVideoCalls()).toEqual([]);
  });
});
