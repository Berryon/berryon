import { MUSE_VIDEO_2_PROMO_END_MS } from "@repo/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const editFalVideoMock = vi.fn();
const originalSelfHostMode = process.env.SELF_HOST_MODE;

async function createService(options?: { configured?: boolean }) {
  const configured = options?.configured ?? true;
  vi.resetModules();
  vi.doMock("../env", () => ({
    env: {
      FAL_KEY: configured ? "test-fal-key" : undefined,
    },
  }));
  vi.doMock("../lib/fal-ai", () => ({
    editFalVideo: editFalVideoMock,
    generateFalImages: vi.fn(),
    generateFalVideo: vi.fn(),
    isFalConfigured: () => configured,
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

  afterEach(() => {
    if (originalSelfHostMode === undefined) {
      delete process.env.SELF_HOST_MODE;
    } else {
      process.env.SELF_HOST_MODE = originalSelfHostMode;
    }
  });

  it("estimates the current Muse supplier rate without platform markup on self-host", async () => {
    process.env.SELF_HOST_MODE = "true";
    const service = await createService();
    const input = {
      model: "muse-video-2",
      duration: 4,
      referenceVideoSeconds: [4.5],
      prompt: "pan",
    };
    const clock = vi.spyOn(Date, "now").mockReturnValue(MUSE_VIDEO_2_PROMO_END_MS - 1);
    try {
      expect(service.estimateVideoMicroUsd(input)).toBe(340_000);
      clock.mockReturnValue(MUSE_VIDEO_2_PROMO_END_MS);
      expect(service.estimateVideoMicroUsd(input)).toBe(680_000);
      process.env.SELF_HOST_MODE = "false";
      expect(service.estimateVideoMicroUsd(input)).toBe(816_000);
    } finally {
      clock.mockRestore();
    }
  });

  it("uses the shared registry to reject APIMart-owned video models", async () => {
    const service = await createService();

    expect(service.canExecuteModel("kling-v3-pro")).toBe(false);
    expect(service.canExecuteModel("happy-horse")).toBe(false);
  });

  it("executes fal-capable models across registry boundaries in Self-Host mode (fal-only)", async () => {
    process.env.SELF_HOST_MODE = "true";
    const service = await createService({ configured: true });

    expect(service.canExecuteModel("kling-v3-pro")).toBe(true);
    expect(service.canExecuteModel("seedance-2.0")).toBe(true);
    expect(service.canExecuteModel("happy-horse")).toBe(true);
    expect(service.canExecuteModel("nano-banana-2")).toBe(true);
    expect(service.canExecuteModel("gpt-image-2.6-flare")).toBe(true);
    expect(service.canExecuteModel("seedream-4.5")).toBe(true);
    expect(service.canExecuteModel("midjourney-v8.2")).toBe(false);
    expect(service.canExecuteModel("veo-3.1-fast-generate-preview")).toBe(true);
  });

  it("returns false for all models in Self-Host mode when fal.ai is not configured", async () => {
    process.env.SELF_HOST_MODE = "true";
    const service = await createService({ configured: false });

    expect(service.canExecuteModel("kling-v3-pro")).toBe(false);
    expect(service.canExecuteModel("nano-banana-2")).toBe(false);
    expect(service.canExecuteModel("seedream-4.5")).toBe(false);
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
