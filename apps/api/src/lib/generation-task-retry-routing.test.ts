import { describe, expect, it } from "vitest";
import { prepareStoredGenerationTaskSubmission } from "./generation-task-resubmission";
import {
  resolveRetryTaskRouting,
  retryRequiresDurableInput,
} from "./generation-task-retry-service";

describe("generation task retry routing", () => {
  it("reapplies the capability gate instead of copying the global engine blindly", () => {
    const task = {
      type: "image_generate" as const,
      providerModel: "fal-ai/flux-2-pro/outpaint",
      requestPayload: {
        operation: "expand",
        payload: {
          imageData: "data:image/png;base64,AAAA",
          sourceWidth: 100,
          sourceHeight: 100,
          targetWidth: 200,
          targetHeight: 200,
          offsetX: 50,
          offsetY: 50,
        },
      },
    };

    expect(resolveRetryTaskRouting(task, "cloudflare_workflow")).toEqual({
      executionEngine: "legacy_worker",
      migratedProvider: null,
    });
    expect(retryRequiresDurableInput(task, "cloudflare_workflow")).toBe(true);
    expect(retryRequiresDurableInput(task, "legacy_worker")).toBe(false);
  });

  it("routes URL-bound expand and video retries to their reviewed providers", () => {
    expect(
      resolveRetryTaskRouting(
        {
          type: "image_generate",
          providerModel: "fal-ai/flux-2-pro/outpaint",
          requestPayload: {
            operation: "expand",
            payload: {
              imageData: "https://img.berryon.ai/source.png",
              sourceWidth: 100,
              sourceHeight: 100,
              targetWidth: 200,
              targetHeight: 200,
              offsetX: 50,
              offsetY: 50,
            },
          },
        },
        "cloudflare_workflow",
      ),
    ).toEqual({ executionEngine: "cloudflare_workflow", migratedProvider: "fal" });

    expect(
      resolveRetryTaskRouting(
        {
          type: "video_edit",
          providerModel: "happy-horse",
          requestPayload: {
            projectId: "00000000-0000-4000-8000-000000000001",
            model: "happy-horse",
            prompt: "Restyle the clip",
            videoUrl: "https://img.berryon.ai/source.mp4",
            inputDuration: 5,
            inputWidth: 1280,
            inputHeight: 720,
            resolution: "720p",
          },
        },
        "cloudflare_workflow",
      ),
    ).toEqual({ executionEngine: "cloudflare_workflow", migratedProvider: "apimart" });
  });

  it("checks availability against the migrated provider before retrying", async () => {
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: {
          type: "image_generate",
          providerModel: "nano-banana-2",
          requestPayload: {
            operation: "generate",
            payload: {
              prompt: "Retry with fal",
              model: "nano-banana-2",
              aspectRatio: "1:1",
              imageSize: "1K",
              numberOfImages: 1,
            },
          },
        },
        providerOverride: "fal",
        aiService: {
          canExecuteModel: () => false,
          canExecuteProvider: (provider) => provider === "fal",
        },
      }),
    ).resolves.toMatchObject({ provider: "fal" });
  });

  it("retries Bria decomposition on fal with its fixed request quote", async () => {
    const task = {
      type: "image_generate" as const,
      providerModel: "bria-ad-delayer",
      requestPayload: {
        operation: "decompose",
        inputPreparation: "media-v1",
        payload: {
          imageUrl: "https://img.berryon.ai/source.webp",
          model: "bria-ad-delayer",
          textMode: "font",
        },
      },
    };

    expect(resolveRetryTaskRouting(task, "cloudflare_workflow")).toEqual({
      executionEngine: "cloudflare_workflow",
      migratedProvider: "fal",
    });
    await expect(
      prepareStoredGenerationTaskSubmission({
        task,
        aiService: { canExecuteModel: (model) => model === "bria-ad-delayer" },
      }),
    ).resolves.toMatchObject({
      provider: "fal",
      microUsdToReserve: 360_000,
      quote: { microUsd: 360_000 },
      pricingVersion: expect.stringMatching(/^[a-f0-9]{16}$/),
    });
  });
});

it("retries native Inpaint on APIMart using the stored alpha mask and the same retail quote", async () => {
  const task = {
    type: "image_generate" as const,
    providerModel: "gpt-image-2-official",
    requestPayload: {
      operation: "inpaint",
      payload: {
        projectId: "00000000-0000-4000-8000-000000000001",
        prompt: "red hat",
        imageData: "https://img.berryon.ai/source.png",
        maskData: "https://img.berryon.ai/alpha.png",
      },
    },
  };
  expect(resolveRetryTaskRouting(task, "cloudflare_workflow")).toEqual({
    executionEngine: "cloudflare_workflow",
    migratedProvider: "apimart",
  });
  expect(retryRequiresDurableInput(task, "cloudflare_workflow")).toBe(false);
  expect(
    await prepareStoredGenerationTaskSubmission({
      task,
      aiService: { canExecuteModel: (model) => model === "gpt-image-2-official" },
    }),
  ).toMatchObject({
    provider: "apimart",
    microUsdToReserve: 96_000,
    quote: { microUsd: 96_000 },
    pricingVersion: expect.stringMatching(/^[a-f0-9]{16}$/),
  });
  expect(task.requestPayload.payload.maskData).toBe("https://img.berryon.ai/alpha.png");
});
