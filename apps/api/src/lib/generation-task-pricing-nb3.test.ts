import { describe, expect, it, vi } from "vitest";
import { GenerationTaskSubmissionError } from "./generation-task-service-helpers";
import { isAutomaticLayerize } from "./layerize-finalization";

const readVerifiedImageDimensionsMock = vi.hoisted(() => vi.fn());

vi.mock("./media-resource-access", () => ({
  readVerifiedImageDimensions: readVerifiedImageDimensionsMock,
}));

import { buildRequestPayload, getMicroUsdToReserve } from "./generation-task-pricing";

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";

describe("Nano Banana 3 pricing & finalization rules", () => {
  it("rejects NB3 8K upscale when input pixels <= 2_097_152 and accepts strictly greater", async () => {
    readVerifiedImageDimensionsMock.mockResolvedValueOnce({ width: 2048, height: 1024 });

    await expect(
      getMicroUsdToReserve({
        type: "image_upscale",
        request: {
          imageData: "https://img.berryon.ai/small.png",
          upscaleFactor: "x2",
          engine: "nano-banana-3",
          targetResolution: "8K",
        },
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof GenerationTaskSubmissionError &&
        err.status === 400 &&
        err.code === "INVALID_UPSCALE_DIMENSIONS",
    );

    readVerifiedImageDimensionsMock.mockResolvedValueOnce({ width: 2048, height: 1025 });
    // 8K ($0.3402) + 1 ref ($0.0017) = $0.3419 * 1.2 = 410_280 micro-USD
    await expect(
      getMicroUsdToReserve({
        type: "image_upscale",
        request: {
          imageData: "https://img.berryon.ai/large.png",
          upscaleFactor: "x2",
          engine: "nano-banana-3",
          targetResolution: "8K",
        },
      }),
    ).resolves.toBe(410_280);
  });

  it("quotes NB3 inpaint by clamped dimension tier and extra reference count", async () => {
    readVerifiedImageDimensionsMock.mockResolvedValueOnce({ width: 1024, height: 1024 });
    // 1K ($0.0336) + 2 refs ($0.0034) = $0.037 * 1.2 = 44_400 micro-USD
    await expect(
      getMicroUsdToReserve({
        type: "image_inpaint",
        request: {
          projectId: PROJECT_ID,
          prompt: "replace cup",
          imageData: "https://img.berryon.ai/base.png",
          maskData: "https://img.berryon.ai/mask.png",
        },
      }),
    ).resolves.toBe(44_400);

    readVerifiedImageDimensionsMock.mockResolvedValueOnce({ width: 1600, height: 1200 });
    // 2K ($0.0504) + 4 refs (base + mask + 2 extra = $0.0068) = $0.0572 * 1.2 = 68_640 micro-USD
    await expect(
      getMicroUsdToReserve({
        type: "image_inpaint",
        request: {
          projectId: PROJECT_ID,
          prompt: "replace cup",
          imageData: "https://img.berryon.ai/base.png",
          maskData: "https://img.berryon.ai/mask.png",
          referenceImages: ["https://img.berryon.ai/ref-1.png", "https://img.berryon.ai/ref-2.png"],
        },
      }),
    ).resolves.toBe(68_640);
  });

  it("rejects NB3 inpaint when aspect ratio is outside 1:8..8:1 before reserving balance", async () => {
    readVerifiedImageDimensionsMock.mockResolvedValueOnce({ width: 2000, height: 200 });
    await expect(
      getMicroUsdToReserve({
        type: "image_inpaint",
        request: {
          projectId: PROJECT_ID,
          prompt: "replace cup",
          imageData: "https://img.berryon.ai/banner.png",
          maskData: "https://img.berryon.ai/mask.png",
        },
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof GenerationTaskSubmissionError &&
        err.status === 400 &&
        err.code === "INVALID_INPAINT_DIMENSIONS",
    );

    readVerifiedImageDimensionsMock.mockResolvedValueOnce({ width: 200, height: 2000 });
    await expect(
      getMicroUsdToReserve({
        type: "image_inpaint",
        request: {
          projectId: PROJECT_ID,
          prompt: "replace cup",
          imageData: "https://img.berryon.ai/tall.png",
          maskData: "https://img.berryon.ai/mask.png",
        },
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof GenerationTaskSubmissionError &&
        err.status === 400 &&
        err.code === "INVALID_INPAINT_DIMENSIONS",
    );
  });

  it("treats both nano-banana-3 and seedream-5-pro as automatic layerize models", () => {
    const tagged = {
      operation: "decompose" as const,
      payload: { imageUrl: "https://img.berryon.ai/src.png" },
    };
    expect(isAutomaticLayerize({ providerModel: "nano-banana-3" }, tagged)).toBe(true);
    expect(isAutomaticLayerize({ providerModel: "seedream-5-pro" }, tagged)).toBe(true);
    expect(isAutomaticLayerize({ providerModel: "bria-ad-delayer" }, tagged)).toBe(false);
  });

  it("reserves 3x quote for NB3 editableSvg and quotes fixed fee for vectorize", async () => {
    await expect(
      getMicroUsdToReserve({
        type: "image_generate",
        request: {
          prompt: "Editorial poster",
          model: "nano-banana-3",
          imageSize: "1K",
          aspectRatio: "3:4",
          numberOfImages: 1,
          editableSvg: true,
        },
      }),
    ).resolves.toBe(120_960);

    await expect(
      getMicroUsdToReserve({
        type: "image_vectorize",
        request: { imageData: "https://img.berryon.ai/logo.png" },
      }),
    ).resolves.toBe(12_000);

    expect(
      buildRequestPayload({
        type: "image_vectorize",
        request: { imageData: "https://img.berryon.ai/logo.png" },
      }),
    ).toEqual({
      operation: "vectorize",
      payload: { imageData: "https://img.berryon.ai/logo.png" },
    });
  });
});
