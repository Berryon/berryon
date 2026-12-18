import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildRequestPayload, getMicroUsdToReserve } from "./generation-task-pricing";
import { prepareStoredGenerationTaskSubmission } from "./generation-task-resubmission";

const dimensions = vi.hoisted(() => vi.fn());
vi.mock("./media-resource-access", () => ({ readVerifiedImageDimensions: dimensions }));
vi.mock("@repo/shared", async (importOriginal) => {
  const shared = await importOriginal<typeof import("@repo/shared")>();
  return {
    ...shared,
    ...Object.fromEntries(
      Object.keys(shared)
        .filter((key) => /^quote.*MicroUsd$/.test(key))
        .map((key) => [
          key,
          () => {
            throw new Error(`unexpected quote: ${key}`);
          },
        ]),
    ),
  };
});

const imageData = "https://img.berryon.ai/input.png";
const aiService = { canExecuteModel: () => true };
const generate = {
  type: "image_generate",
  request: {
    prompt: "a tea cup",
    model: "nano-banana-2",
    aspectRatio: "1:1",
    imageSize: "1K",
    numberOfImages: 1,
  },
} as const;

describe("self-host task admission without a price catalog", () => {
  beforeEach(() => {
    vi.stubEnv("SELF_HOST_MODE", "true");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    dimensions.mockReset();
  });

  it.each([
    generate,
    {
      type: "video_generate",
      request: { model: "muse-video-2", prompt: "A blue boat", duration: 4, aspectRatio: "16:9" },
    },
    {
      type: "video_generate",
      request: {
        prompt: "a tea cup",
        model: "veo-3.1-fast-generate-preview",
        duration: 4,
        aspectRatio: "16:9",
      },
    },
    {
      type: "video_edit",
      request: {
        projectId: "00000000-0000-4000-8000-000000000001",
        prompt: "a tea cup",
        model: "happy-horse",
        inputDuration: 5,
        inputWidth: 512,
        inputHeight: 512,
        resolution: "720p",
        videoUrl: "https://img.berryon.ai/input.mp4",
      },
    },
  ] as const)("admits $type and retries without reading any price", async (job) => {
    await expect(getMicroUsdToReserve(job)).resolves.toBe(0);
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: {
          type: job.type,
          providerModel: job.request.model,
          requestPayload: buildRequestPayload(job),
        },
        aiService,
      }),
    ).resolves.toMatchObject({ microUsdToReserve: 0 });
    expect(dimensions).not.toHaveBeenCalled();
  });

  it("still verifies upscale image metadata before admitting a self-host job", async () => {
    dimensions.mockResolvedValue({ width: 1280, height: 800 });
    await expect(
      getMicroUsdToReserve({ type: "image_upscale", request: { imageData, upscaleFactor: "x2" } }),
    ).resolves.toBe(0);
    expect(dimensions).toHaveBeenCalledWith(imageData);
  });

  it("does not grant unpriced generation on Cloud", async () => {
    vi.stubEnv("SELF_HOST_MODE", "false");
    await expect(getMicroUsdToReserve(generate)).rejects.toThrow("unexpected quote");
  });

  it("rejects undersized 8K sources and invalid inpaint aspect ratios on submission and retry", async () => {
    const upscale = {
      type: "image_upscale",
      request: { imageData, upscaleFactor: "x2", engine: "nano-banana-3", targetResolution: "8K" },
    } as const;
    const mask = {
      type: "image_inpaint",
      request: {
        imageData,
        maskData: imageData,
        prompt: "a mountain",
        projectId: "00000000-0000-4000-8000-000000000001",
      },
    } as const;
    for (const [task, code] of [
      [upscale, "INVALID_UPSCALE_DIMENSIONS"],
      [mask, "INVALID_INPAINT_DIMENSIONS"],
    ] as const) {
      dimensions.mockResolvedValue({ width: 2048, height: 128 });
      await expect(getMicroUsdToReserve(task)).rejects.toMatchObject({ code });
      await expect(
        prepareStoredGenerationTaskSubmission({
          task: {
            type: "image_generate",
            providerModel: "nano-banana-3",
            requestPayload: buildRequestPayload(task),
          },
          aiService,
        }),
      ).rejects.toMatchObject({ code });
      dimensions.mockResolvedValue({ width: 2048, height: 1025 });
      await expect(getMicroUsdToReserve(task)).resolves.toBe(0);
    }
  });
});
