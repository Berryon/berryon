import { describe, expect, it, vi } from "vitest";
import type { ProviderStatusObservation } from "../../workflow/contracts";
import {
  APIMART_IMAGE_GENERATIONS_ENDPOINT,
  createApimartImagesProviderAdapter,
  parseApimartImageTaskStatus,
} from "./images";

type FetchMock = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const TASK_ID = "00000000-0000-4000-8000-000000000001";
const ATTEMPT_ID = "00000000-0000-4000-8000-000000000002";

function task(providerModel: string, requestPayload: unknown) {
  return {
    taskId: TASK_ID,
    status: "running" as const,
    provider: "apimart",
    providerModel,
    requestPayload,
    stateVersion: 1,
    cancellationRequestedAt: null,
  };
}

function attempt(providerRequestId: string | null = null) {
  return {
    attemptId: ATTEMPT_ID,
    attemptNumber: 1,
    submissionKey: "stable-submission-key",
    providerEndpoint: APIMART_IMAGE_GENERATIONS_ENDPOINT,
    inputFingerprint: "a".repeat(64),
    providerRequestId,
    providerDeadlineAt: "2099-01-01T00:00:00.000Z",
    pollCount: 0,
  };
}

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function createAdapter(fetchMock: ReturnType<typeof vi.fn<FetchMock>>) {
  return createApimartImagesProviderAdapter({
    apiKey: "apimart-test-key",
    fetchImpl: fetchMock,
    requestTimeoutMs: 1_000,
  });
}

describe("APIMart ordinary image ProviderPort", () => {
  it.each([
    ["nano-banana-2", "gemini-3.1-flash-image-preview", { resolution: "2K", size: "16:9" }],
    ["nano-banana-pro", "gemini-3-pro-image-preview", { resolution: "4K", size: "1:1" }],
    ["seedream-5-lite", "doubao-seedream-5-0-lite", { resolution: "3K", size: "21:9" }],
    ["seedream-5-pro", "doubao-seedream-5-0-pro", { resolution: "2K", size: "4:3" }],
    ["flux-2-pro", "flux-2-pro", { resolution: "1K", size: "3:2" }],
    ["gpt-image-1.5", "gpt-image-1.5-official", { size: "3:2", quality: "high" }],
    [
      "gpt-image-2",
      "gpt-image-2-official",
      { size: "1536x1024", resolution: "1k", quality: "medium" },
    ],
  ] as const)("maps %s to the legacy APIMart request shape", async (model, apiModel, fields) => {
    const fetchMock = vi
      .fn<FetchMock>()
      .mockResolvedValue(
        jsonResponse({ code: 200, data: [{ status: "submitted", task_id: `${model}-task` }] }),
      );
    const requestPayload = {
      operation: "generate",
      ...(model === "gpt-image-2" ? { inputPreparation: "media-v1" } : {}),
      metadata: { agent: { runId: "private" } },
      payload: {
        prompt: "a product photo",
        negativePrompt: "blur",
        model,
        aspectRatio: fields.size === "1536x1024" ? "3:2" : fields.size,
        imageSize:
          model === "gpt-image-2" ? "1K" : "resolution" in fields ? fields.resolution : "1K",
        numberOfImages: 2,
        ...(model === "gpt-image-2" ? { width: 1536, height: 1024 } : {}),
        ...("quality" in fields ? { quality: fields.quality } : {}),
      },
    };
    const result = await createAdapter(fetchMock).submit({
      task: task(model, requestPayload),
      attempt: attempt(),
    });

    expect(result).toEqual({ kind: "accepted", providerRequestId: `${model}-task` });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.apimart.ai/v1/images/generations");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer apimart-test-key");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      model: apiModel,
      prompt: "a product photo\n\nAvoid: blur",
      n: 2,
      ...fields,
    });
  });

  it("maps flux-3-image-klein to one lowercase-resolution image", async () => {
    const fetchMock = vi
      .fn<FetchMock>()
      .mockResolvedValue(jsonResponse({ data: [{ task_id: "klein-task" }] }));
    const result = await createAdapter(fetchMock).submit({
      task: task("flux-3-image-klein", {
        operation: "generate",
        payload: {
          prompt: "add a blue scarf",
          model: "flux-3-image-klein",
          aspectRatio: "1:1",
          imageSize: "2K",
          numberOfImages: 1,
          referenceImages: ["https://cdn.berryon.ai/fox.jpg"],
        },
      }),
      attempt: attempt(),
    });

    expect(result).toEqual({ kind: "accepted", providerRequestId: "klein-task" });
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(init?.body))).toEqual({
      model: "flux-3-image-klein",
      prompt: "add a blue scarf",
      size: "1:1",
      resolution: "2k",
      n: 1,
      image_urls: ["https://cdn.berryon.ai/fox.jpg"],
    });
  });

  it.each(["gpt-image-2.5-flare", "gpt-image-2.5-sunburst"])(
    "submits %s sketch references once with custom dimensions",
    async (model) => {
      const fetchMock = vi
        .fn<FetchMock>()
        .mockResolvedValue(jsonResponse({ data: [{ task_id: "sketch-task" }] }));
      const request = {
        model,
        prompt: "Render the sketch",
        aspectRatio: "1:1",
        imageSize: "1K",
        width: 1024,
        height: 1024,
        quality: "medium",
        referenceImages: ["https://img.berryon.ai/sketch.png"],
      };
      expect(
        await createAdapter(fetchMock).submit({ task: task(model, request), attempt: attempt() }),
      ).toEqual({ kind: "accepted", providerRequestId: "sketch-task" });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
        model,
        prompt: request.prompt,
        size: "1024x1024",
        resolution: "1k",
        quality: "medium",
        image_urls: request.referenceImages,
        n: 1,
      });
    },
  );

  it("maps GPT Image 2.6 GIF output to APIMart frame options", async () => {
    const fetchMock = vi
      .fn<FetchMock>()
      .mockResolvedValue(jsonResponse({ data: [{ task_id: "gif-task" }] }));
    const result = await createAdapter(fetchMock).submit({
      task: task("gpt-image-2.6-flare", {
        operation: "generate",
        payload: {
          prompt: "a looping paper boat",
          model: "gpt-image-2.6-flare",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
          quality: "low",
          outputFormat: "gif",
          frameCount: 16,
          frameDurationMs: 100,
          width: 640,
          height: 640,
        },
      }),
      attempt: attempt(),
    });
    expect(result).toEqual({ kind: "accepted", providerRequestId: "gif-task" });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      model: "gpt-image-2.6-flare",
      prompt: "a looping paper boat",
      n: 1,
      quality: "low",
      size: "640x640",
      output_format: "gif",
      frame_count: 16,
      frame_duration_ms: 100,
    });
  });

  it("accepts an untagged payload with uploaded references", async () => {
    const fetchMock = vi
      .fn<FetchMock>()
      .mockResolvedValue(jsonResponse({ data: [{ task_id: "reference-task" }] }));
    await createAdapter(fetchMock).submit({
      task: task("nano-banana-2", {
        prompt: "edit the object",
        model: "nano-banana-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
        referenceImages: [
          "https://img.berryon.ai/a.png",
          "https://img.berryon.ai/b.jpg",
          "https://cdn.example.com/input.png",
        ],
      }),
      attempt: attempt(),
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      image_urls: [
        "https://img.berryon.ai/a.png",
        "https://img.berryon.ai/b.jpg",
        "https://cdn.example.com/input.png",
      ],
    });
  });

  it("does one POST and leaves transport ambiguity to the Workflow", async () => {
    const fetchMock = vi.fn<FetchMock>().mockRejectedValue(new Error("connection reset"));
    await expect(
      createAdapter(fetchMock).submit({
        task: task("nano-banana-2", { prompt: "cat", model: "nano-banana-2" }),
        attempt: attempt(),
      }),
    ).rejects.toMatchObject({ name: "ApimartTransportError", reason: "transport_error" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    [400, false],
    [429, true],
  ])("returns an explicit HTTP rejection without a second POST", async (status, retryable) => {
    const fetchMock = vi.fn<FetchMock>().mockResolvedValue(new Response("rejected", { status }));
    const result = await createAdapter(fetchMock).submit({
      task: task("nano-banana-2", { prompt: "cat", model: "nano-banana-2" }),
      attempt: attempt(),
    });
    expect(result).toEqual({
      kind: "rejected",
      retryable,
      errorCode: "provider_rejected",
      errorMessage: `APIMart rejected submission (HTTP ${status})`,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reads one status request and returns only scalar output URLs", async () => {
    const fetchMock = vi.fn<FetchMock>().mockResolvedValue(
      jsonResponse({
        code: 200,
        data: {
          id: "provider/task?1",
          status: "completed",
          result: {
            images: [
              { url: ["https://upload.apimart.ai/one.png", "https://upload.apimart.ai/two.png"] },
              { url: "https://upload.apimart.ai/three.png", width: 1024, binary: "ignored" },
            ],
          },
        },
      }),
    );
    const result = await createAdapter(fetchMock).status({
      task: task("nano-banana-2", { prompt: "cat", model: "nano-banana-2" }),
      attempt: attempt("provider/task?1"),
    });
    expect(result).toEqual({
      kind: "succeeded",
      outputs: [
        { sourceUrl: "https://upload.apimart.ai/one.png", mediaType: "image", index: 0 },
        { sourceUrl: "https://upload.apimart.ai/two.png", mediaType: "image", index: 1 },
        { sourceUrl: "https://upload.apimart.ai/three.png", mediaType: "image", index: 2 },
      ],
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://api.apimart.ai/v1/tasks/provider%2Ftask%3F1?language=zh",
    );
  });

  it.each([
    ["pending", { kind: "pending" }],
    ["failed", { kind: "failed", errorCode: "provider_failed", errorMessage: "quota" }],
    [
      "cancelled",
      {
        kind: "failed",
        errorCode: "provider_cancelled",
        errorMessage: "APIMart task was cancelled",
      },
    ],
    [
      "mystery",
      {
        kind: "failed",
        errorCode: "provider_status_unknown",
        errorMessage: "APIMart task returned unknown status: mystery",
      },
    ],
  ] as const)("parses %s task status", (status, expected: ProviderStatusObservation) => {
    expect(parseApimartImageTaskStatus({ data: { status, error: { message: "quota" } } })).toEqual(
      expected,
    );
  });

  it("maps the observed APIMart task safety rejection", () => {
    expect(
      parseApimartImageTaskStatus({
        data: {
          status: "failed",
          error: {
            code: "task_failed",
            type: "task_failed",
            param: "",
            message: "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。",
          },
        },
      }),
    ).toEqual({
      kind: "failed",
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "errors.provider.contentPolicy",
    });
  });

  it("does not pretend APIMart cancellation or lookup is supported", async () => {
    const fetchMock = vi.fn<FetchMock>();
    const adapter = createAdapter(fetchMock);
    const input = {
      task: task("nano-banana-2", { prompt: "cat", model: "nano-banana-2" }),
      attempt: attempt("provider-task"),
    };
    await expect(adapter.lookup(input)).resolves.toEqual({ kind: "unsupported" });
    await expect(adapter.cancel(input)).resolves.toBe("not_supported");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails closed before network access for invalid provider, model, operation, and input", async () => {
    const fetchMock = vi.fn<FetchMock>();
    const adapter = createAdapter(fetchMock);
    const cases = [
      {
        task: {
          ...task("nano-banana-2", { prompt: "cat", model: "nano-banana-2" }),
          provider: "fal",
        },
      },
      { task: task("midjourney-v8.2", { prompt: "cat", model: "midjourney-v8.2" }) },
      { task: task("nano-banana-2", { operation: "upscale", payload: {} }) },
      {
        task: task("nano-banana-2", {
          operation: "generate",
          payload: { prompt: "cat" },
          extra: true,
        }),
      },
      {
        task: task("nano-banana-2", {
          prompt: "cat",
          model: "nano-banana-2",
          referenceImages: ["ftp://bad"],
        }),
      },
    ];
    for (const input of cases) {
      await expect(adapter.submit({ task: input.task, attempt: attempt() })).rejects.toThrow();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

it("runs native Inpaint through the shared APIMart submission/status contract without fal", async () => {
  const inputTask = task("gpt-image-2-official", {
    operation: "inpaint",
    inputPreparation: "media-v1",
    payload: {
      prompt: "red hat",
      imageData: "https://img.berryon.ai/source.png",
      maskData: "https://img.berryon.ai/alpha.png",
    },
  });
  const fetchMock = vi
    .fn<FetchMock>()
    .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "inpaint-1" }] }))
    .mockResolvedValueOnce(
      jsonResponse({
        data: {
          status: "completed",
          result: { images: [{ url: ["https://upload.apimart.ai/result.png"] }] },
        },
      }),
    );
  const adapter = createAdapter(fetchMock);
  expect(await adapter.submit({ task: inputTask, attempt: attempt() })).toEqual({
    kind: "accepted",
    providerRequestId: "inpaint-1",
  });
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
    model: "gpt-image-2-official",
    prompt: "red hat",
    image_urls: ["https://img.berryon.ai/source.png"],
    mask_url: "https://img.berryon.ai/alpha.png",
    size: "auto",
    resolution: "1k",
    quality: "medium",
    output_format: "webp",
    n: 1,
  });
  expect(await adapter.status({ task: inputTask, attempt: attempt("inpaint-1") })).toMatchObject({
    kind: "succeeded",
    outputs: [{ mediaType: "image", index: 0 }],
  });
  expect(await adapter.cancel({ task: inputTask, attempt: attempt("inpaint-1") })).toBe(
    "not_supported",
  );
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("submits kling-v4-long-image without still-image fields", async () => {
  const fetchMock = vi
    .fn<FetchMock>()
    .mockResolvedValue(
      jsonResponse({ code: 200, data: [{ status: "submitted", task_id: "long-image-task" }] }),
    );
  const result = await createAdapter(fetchMock).submit({
    task: task("kling-v4-long-image", {
      operation: "generate",
      payload: {
        model: "kling-v4-long-image",
        prompt: "Product page for @Image1",
        imageSize: "1K",
        aspectRatio: "1:1",
        numberOfImages: 1,
        referenceImages: ["https://img.berryon.ai/product.png"],
        longImage: { skill: "ecommerce", length: "short" },
      },
    }),
    attempt: attempt(),
  });
  expect(result).toEqual({ kind: "accepted", providerRequestId: "long-image-task" });
  expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
    model: "kling-v4-long-image",
    prompt: "Product page for @Image1",
    skill: "ecommerce",
    resolution: "1K",
    length: "short",
    image_urls: ["https://img.berryon.ai/product.png"],
  });
});
