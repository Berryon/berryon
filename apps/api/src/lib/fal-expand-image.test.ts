import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ read: vi.fn(), upload: vi.fn(), subscribe: vi.fn() }));
vi.mock("./image-buffer", () => ({ resolveImageToBuffer: mocks.read }));
vi.mock("../env", () => ({ env: { FAL_KEY: "test-key" } }));
vi.mock("@fal-ai/client", () => ({
  fal: { config: vi.fn(), storage: { upload: mocks.upload }, subscribe: mocks.subscribe },
}));
vi.mock("./fal-ai-utils", () => ({
  withRetry: (operation: () => Promise<unknown>) => operation(),
  downloadFalFile: async () => new Response("result"),
}));

import { buildFluxOutpaintInput, expandFalImage } from "./fal-expand-image";

const margins = {
  left: 120,
  right: 220,
  top: 40,
  bottom: 80,
};

describe("fal expand model input", () => {
  it.each(["jpeg", "png", "webp"] as const)(
    "forwards unchanged %s sources without a conversion upload",
    async (format) => {
      vi.clearAllMocks();
      mocks.read.mockResolvedValue(
        await sharp({ create: { width: 100, height: 50, channels: 3, background: "red" } })
          .toFormat(format)
          .toBuffer(),
      );
      mocks.subscribe.mockResolvedValue({
        requestId: "expand-1",
        data: { images: [{ url: "https://example.com/result.jpg" }] },
      });
      const result = await expandFalImage({
        imageData: "https://img.berryon.ai/generation-results/task/0",
        sourceWidth: 100,
        sourceHeight: 50,
        targetWidth: 200,
        targetHeight: 50,
        offsetX: 0,
        offsetY: 0,
      });
      expect(mocks.upload).not.toHaveBeenCalled();
      expect(mocks.subscribe).toHaveBeenCalledWith(
        "fal-ai/flux-2-pro/outpaint",
        expect.objectContaining({
          input: expect.objectContaining({
            image_url: "https://img.berryon.ai/generation-results/task/0",
            output_format: "jpeg",
            expand_right: 100,
          }),
        }),
      );
      expect(result.mimeType).toBe("image/jpeg");
    },
  );

  it("uploads even an unchanged local source for direct outpaint", async () => {
    vi.clearAllMocks();
    mocks.read.mockResolvedValue(
      await sharp({ create: { width: 100, height: 50, channels: 3, background: "red" } })
        .png()
        .toBuffer(),
    );
    mocks.upload.mockResolvedValue("https://fal.media/input.png");
    mocks.subscribe.mockResolvedValue({
      requestId: "expand-2",
      data: { images: [{ url: "https://example.com/result.jpg" }] },
    });
    await expandFalImage({
      imageData: "http://localhost:8080/media/assets/input.png",
      sourceWidth: 100,
      sourceHeight: 50,
      targetWidth: 200,
      targetHeight: 50,
      offsetX: 0,
      offsetY: 0,
    });
    expect(mocks.upload).toHaveBeenCalledOnce();
    expect(mocks.subscribe).toHaveBeenCalledWith(
      "fal-ai/flux-2-pro/outpaint",
      expect.objectContaining({
        input: expect.objectContaining({ image_url: "https://fal.media/input.png" }),
      }),
    );
  });

  it("builds flux outpaint input using per-side expansion", () => {
    expect(buildFluxOutpaintInput("https://example.com/source.png", margins)).toEqual({
      image_url: "https://example.com/source.png",
      expand_left: 120,
      expand_right: 220,
      expand_top: 40,
      expand_bottom: 80,
      auto_crop: false,
      enable_safety_checker: true,
      output_format: "jpeg",
    });
  });
});
