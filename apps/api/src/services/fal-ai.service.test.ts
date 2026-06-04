import { beforeEach, describe, expect, it, vi } from "vitest";

const editFalVideoMock = vi.fn();

async function createService() {
  vi.resetModules();
  vi.doMock("../env", () => ({
    env: {
      FAL_KEY: "test-fal-key",
    },
  }));
  vi.doMock("../lib/fal-ai", () => ({
    editFalVideo: editFalVideoMock,
    generateFalImages: vi.fn(),
    generateFalVideo: vi.fn(),
    inpaintFalImage: vi.fn(),
    isFalConfigured: () => true,
    removeFalBackground: vi.fn(),
    upscaleFalImage: vi.fn(),
  }));

  const { FalAIService } = await import("./fal-ai.service");
  return new FalAIService();
}

describe("FalAIService", () => {
  beforeEach(() => {
    editFalVideoMock.mockReset();
  });

  it("uses the shared registry to reject APIMart-owned video models", async () => {
    const service = await createService();

    expect(service.canExecuteModel("kling-v3-pro")).toBe(false);
    expect(service.canExecuteModel("happy-horse")).toBe(false);
  });

  it("delegates video edits to the fal adapter", async () => {
    const service = await createService();
    const result = {
      videoData: Buffer.from("edited-video"),
      mimeType: "video/mp4",
      durationMs: 1234,
    };
    const params = {
      projectId: "00000000-0000-4000-8000-000000000000",
      prompt: "Make the camera orbit clockwise",
      videoUrl: "https://example.com/input.mp4",
      inputDuration: 5,
      inputWidth: 1280,
      inputHeight: 720,
      resolution: "1080p" as const,
      model: "happy-horse" as const,
    };
    editFalVideoMock.mockResolvedValueOnce(result);

    await expect(service.editVideo(params)).resolves.toBe(result);

    expect(editFalVideoMock).toHaveBeenCalledWith(params);
  });
});
