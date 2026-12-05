import { describe, expect, it, vi } from "vitest";
import type { PreparedAttempt, WorkflowTaskRecord } from "../workflow/contracts";
import { buildProviderSubmissionInput, createProviderRouter } from "./provider-router";

function task(
  provider: string,
  providerModel: string,
  operation = "generate",
  payload: Record<string, unknown> = {},
): WorkflowTaskRecord {
  return {
    taskId: "00000000-0000-4000-8000-000000000001",
    status: "queued",
    provider,
    providerModel,
    requestPayload: {
      operation,
      payload: {
        model: providerModel,
        prompt: "A ceramic cup",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
        ...payload,
      },
    },
    stateVersion: 0,
    cancellationRequestedAt: null,
  };
}

describe("generation provider router", () => {
  it.each([
    ["fal-image", "fal-ai/nano-banana-2"],
    ["fal-tool-image", "fal-ai/seedvr/upscale/image"],
    ["fal-expand", "fal-ai/flux-2-pro/outpaint"],
    ["fal-decompose", "bria/ad-delayer"],
  ])("wires the attempt callback through %s", async (adapterKind, endpoint) => {
    const queued = task("fal", "nano-banana-2");
    queued.requestPayload = { executionSpec: { version: 1, adapterKind, endpoint, input: {} } };
    const attempt: PreparedAttempt = {
      attemptId: "00000000-0000-4000-8000-000000000002",
      attemptNumber: 1,
      submissionKey: "test",
      providerEndpoint: endpoint,
      inputFingerprint: "a".repeat(64),
      providerRequestId: null,
      providerDeadlineAt: "2026-09-22T00:00:00Z",
      pollCount: 0,
      status: "submitting",
    };
    const webhookUrl = "https://runtime.example/provider-callback/fal/task/attempt/token";
    const webhook = vi.fn(async () => webhookUrl);
    const request = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({ request_id: "fal-request" }));
    try {
      const provider = createProviderRouter({ falApiKey: "test", falWebhookUrl: webhook });
      await expect(provider.submit({ task: queued, attempt })).resolves.toMatchObject({
        kind: "accepted",
        providerRequestId: "fal-request",
      });
      expect(webhook).toHaveBeenCalledExactlyOnceWith({ task: queued, attempt });
      expect(new URL(String(request.mock.calls[0][0])).searchParams.get("fal_webhook")).toBe(
        webhookUrl,
      );
    } finally {
      request.mockRestore();
    }
  });

  it("routes Bria decomposition through its separate fal endpoint", () => {
    expect(
      buildProviderSubmissionInput(
        task("fal", "bria-ad-delayer", "decompose", {
          imageUrl: "https://img.berryon.ai/ad.png",
          textMode: "font",
        }),
      ),
    ).toEqual({
      endpoint: "bria/ad-delayer",
      input: { image_url: "https://img.berryon.ai/ad.png", text_mode: "font" },
    });
  });
  it("builds the exact fal ordinary submission before persisting an attempt", () => {
    expect(buildProviderSubmissionInput(task("fal", "seedream-4.5"))).toMatchObject({
      endpoint: "fal-ai/bytedance/seedream/v4.5/text-to-image",
      input: { prompt: "A ceramic cup", num_images: 1 },
    });
  });

  it("selects a fal edit endpoint from the immutable request shape", () => {
    expect(
      buildProviderSubmissionInput(
        task("fal", "nano-banana-2", "generate", {
          referenceImages: ["https://img.berryon.ai/reference.png"],
        }),
      ),
    ).toMatchObject({
      endpoint: "fal-ai/nano-banana-2/edit",
      input: { image_urls: ["https://img.berryon.ai/reference.png"] },
    });
  });

  it("builds APIMart and fal tool submissions without a network side effect", () => {
    expect(buildProviderSubmissionInput(task("apimart", "gpt-image-2"))).toEqual({
      endpoint: "v1/images/generations",
      input: {
        model: "gpt-image-2-official",
        prompt: "A ceramic cup",
        n: 1,
        resolution: "1k",
        size: "1:1",
      },
    });
    expect(
      buildProviderSubmissionInput(
        task("fal", "fal-ai/seedvr/upscale/image", "upscale", {
          imageData: "https://img.berryon.ai/input.png",
          upscaleFactor: "x4",
        }),
      ),
    ).toEqual({
      endpoint: "fal-ai/seedvr/upscale/image",
      input: {
        image_url: "https://img.berryon.ai/input.png",
        upscale_mode: "factor",
        upscale_factor: 4,
        output_format: "png",
      },
    });
    expect(
      buildProviderSubmissionInput({
        ...task("apimart", "happy-horse"),
        requestPayload: {
          operation: "video_generate",
          payload: {
            model: "happy-horse",
            prompt: "A ceramic cup",
            aspectRatio: "1:1",
            duration: 5,
            resolution: "1080p",
          },
        },
      }),
    ).toMatchObject({
      endpoint: "v1/videos/generations",
      input: {
        model: "happyhorse-1.0",
        prompt: "A ceramic cup",
        duration: 5,
      },
    });
    expect(
      buildProviderSubmissionInput(
        task("fal", "fal-ai/flux-2-pro/outpaint", "expand", {
          imageData: "https://img.berryon.ai/source.png",
          sourceWidth: 1000,
          sourceHeight: 800,
          targetWidth: 1400,
          targetHeight: 1000,
          offsetX: 200,
          offsetY: 100,
        }),
      ),
    ).toEqual({
      endpoint: "fal-ai/flux-2-pro/outpaint",
      input: {
        image_url: "https://img.berryon.ai/source.png",
        expand_left: 200,
        expand_right: 200,
        expand_top: 100,
        expand_bottom: 100,
        auto_crop: false,
        enable_safety_checker: true,
        output_format: "jpeg",
      },
    });
    expect(
      buildProviderSubmissionInput({
        ...task("apimart", "seedream-5-pro"),
        requestPayload: {
          operation: "decompose",
          payload: {
            imageUrl: "https://img.berryon.ai/source.png",
            mode: "quality",
          },
        },
      }),
    ).toEqual({
      endpoint: "v1/images/generations",
      input: {
        model: "seedream-5-0-pro",
        image_urls: ["https://img.berryon.ai/source.png"],
        layer_decomposition: true,
        size: "2K",
        output_format: "jpeg",
        nsfw_check: true,
      },
    });
    expect(
      buildProviderSubmissionInput(
        task("apimart", "midjourney-v8.2", "generate", {
          imageSize: "1K",
          numberOfImages: 4,
          midjourneyOptions: { raw: true },
        }),
      ),
    ).toMatchObject({
      endpoint: "v1/midjourney/generations",
      input: {
        version: "8.2",
        speed: "fast",
        raw: true,
      },
    });
  });

  it("fails closed for an unregistered capability or a missing provider secret", async () => {
    expect(() => buildProviderSubmissionInput(task("apimart", "unknown-model"))).toThrow(
      "unsupported_generation_capability",
    );

    const router = createProviderRouter({ falApiKey: "fal-key" });
    await expect(
      router.submit({
        task: task("apimart", "gpt-image-2"),
        attempt: {
          attemptId: "00000000-0000-4000-8000-000000000002",
          attemptNumber: 1,
          submissionKey: "key",
          providerEndpoint: "v1/images/generations",
          inputFingerprint: "a".repeat(64),
          providerRequestId: null,
          providerDeadlineAt: "2099-01-01T00:00:00.000Z",
          pollCount: 0,
        },
      }),
    ).rejects.toThrow("APIMART_API_KEY is required");
  });
});

it("routes native GPT Inpaint to APIMart without a fal key", async () => {
  const task = {
    taskId: "inpaint-task",
    status: "running" as const,
    provider: "apimart",
    providerModel: "gpt-image-2-official",
    stateVersion: 1,
    cancellationRequestedAt: null,
    requestPayload: {
      operation: "inpaint",
      payload: {
        prompt: "red hat",
        imageData: "https://img.berryon.ai/source.png",
        maskData: "https://img.berryon.ai/alpha.png",
      },
    },
  };
  const submission = buildProviderSubmissionInput(task);
  expect(submission.endpoint).toBe("v1/images/generations");
  expect(submission.input).toMatchObject({
    model: "gpt-image-2-official",
    mask_url: "https://img.berryon.ai/alpha.png",
  });
  const provider = createProviderRouter({ apimartApiKey: "test" });
  expect(
    await provider.cancel({
      task,
      attempt: {
        attemptId: "attempt",
        attemptNumber: 1,
        submissionKey: "key",
        providerEndpoint: submission.endpoint,
        inputFingerprint: "fingerprint",
        providerRequestId: "request",
        providerDeadlineAt: "2099-01-01T00:00:00.000Z",
        pollCount: 0,
      },
    }),
  ).toBe("not_supported");
});
