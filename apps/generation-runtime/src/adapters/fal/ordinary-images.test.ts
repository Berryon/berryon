import { describe, expect, it, vi } from "vitest";
import { FAL_MAX_RESPONSE_BYTES } from "./http";
import { createFalOrdinaryImagesProviderAdapter } from "./ordinary-images";

const TASK = {
  taskId: "00000000-0000-4000-8000-000000000001",
  status: "running" as const,
  provider: "fal",
  providerModel: "seedream-4.5",
  requestPayload: {
    operation: "generate",
    metadata: { agent: { runId: "private" } },
    payload: {
      projectId: "project-private",
      prompt: "A ceramic cup",
      negativePrompt: "blur",
      model: "seedream-4.5",
      aspectRatio: "16:9",
      imageSize: "2K",
      numberOfImages: 2,
    },
  },
  stateVersion: 1,
  cancellationRequestedAt: null,
};

const ATTEMPT = {
  attemptId: "00000000-0000-4000-8000-000000000002",
  attemptNumber: 1,
  submissionKey: "submission-key",
  providerEndpoint: "fal-ai/bytedance/seedream/v4.5/text-to-image",
  inputFingerprint: "a".repeat(64),
  providerRequestId: "request/id?private=false",
  providerDeadlineAt: "2099-01-01T00:00:00.000Z",
  pollCount: 0,
};

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function createFetchMock() {
  return vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
}

function taskForModel(model: string, referenceImages?: string[]) {
  return {
    ...TASK,
    providerModel: model,
    requestPayload: {
      operation: "generate",
      payload: {
        prompt: "A ceramic cup",
        model,
        aspectRatio: model === "gpt-image-2" ? "1:1" : "1:1",
        imageSize: model === "seedream-4.5" || model === "seedream-5-lite" ? "2K" : "1K",
        numberOfImages:
          model === "flux-2-pro" || model === "flux-3-image" || model === "nano-banana-2.1" ? 1 : 2,
        ...(model === "gpt-image-2" || model.startsWith("gpt-image-2.6")
          ? { width: 1024, height: 1024, quality: "medium" }
          : {}),
        ...(model === "ideogram-4.5" ? { quality: "medium" } : {}),
        ...(referenceImages ? { referenceImages } : {}),
      },
    },
  };
}

describe("fal ordinary image ProviderPort adapter", () => {
  it("submits one raw POST per endpoint shape without retries", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      jsonResponse({ request_id: "fal-request-1" }, 202),
    );
    const adapter = createFalOrdinaryImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.submit({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "accepted",
      providerRequestId: "fal-request-1",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://queue.fal.run/fal-ai/bytedance/seedream/v4.5/text-to-image");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("authorization")).toBe("Key fal-secret");
    expect(JSON.parse(String(init?.body))).toEqual({
      prompt: "A ceramic cup",
      image_size: expect.objectContaining({
        width: expect.any(Number),
        height: expect.any(Number),
      }),
      num_images: 2,
    });
  });

  it("submits animated GIF output through the 2.6 text-to-image endpoint", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      jsonResponse({ request_id: "gif-request" }, 202),
    );
    const adapter = createFalOrdinaryImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });
    const task = {
      ...TASK,
      providerModel: "gpt-image-2.6-sunburst",
      requestPayload: {
        operation: "generate",
        payload: {
          prompt: "a looping paper boat",
          model: "gpt-image-2.6-sunburst",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
          quality: "low",
          width: 640,
          height: 640,
          outputFormat: "gif",
          frameCount: 16,
          frameDurationMs: 100,
        },
      },
    };
    const endpoint = "openai/gpt-image-2.6/sunburst/text-to-image";

    await expect(
      adapter.submit({ task, attempt: { ...ATTEMPT, providerEndpoint: endpoint } }),
    ).resolves.toEqual({ kind: "accepted", providerRequestId: "gif-request" });
    expect(fetchMock.mock.calls[0][0]).toBe(`https://queue.fal.run/${endpoint}`);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      image_size: { width: 640, height: 640 },
      num_images: 1,
      output_format: "gif",
      frame_count: 16,
      frame_duration_ms: 100,
    });
  });

  it("does not retry or hide an ambiguous submit transport failure", async () => {
    const fetchMock = createFetchMock().mockRejectedValueOnce(new Error("network secret"));
    const adapter = createFalOrdinaryImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.submit({ task: TASK, attempt: ATTEMPT })).rejects.toThrow(
      "fal request transport failed",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    [400, false],
    [429, true],
  ])("classifies HTTP %i submission rejection as retryable=%s", async (status, retryable) => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(new Response("rejected", { status }));
    const adapter = createFalOrdinaryImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.submit({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "rejected",
      retryable,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("preserves sanitized content-policy failures from submit, status, and result responses", async () => {
    const policy = {
      detail: [
        {
          type: "content_policy_violation",
          msg: "Private provider explanation that must not escape",
        },
      ],
    };
    const failure = {
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "errors.provider.contentPolicy",
    };

    const submitAdapter = createFalOrdinaryImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: createFetchMock().mockResolvedValueOnce(jsonResponse(policy, 422)),
    });
    await expect(submitAdapter.submit({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "rejected",
      retryable: false,
      ...failure,
    });

    const statusAdapter = createFalOrdinaryImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: createFetchMock().mockResolvedValueOnce(jsonResponse(policy, 422)),
    });
    await expect(statusAdapter.status({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "failed",
      ...failure,
    });

    const resultAdapter = createFalOrdinaryImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: createFetchMock()
        .mockResolvedValueOnce(jsonResponse({ status: "COMPLETED" }))
        .mockResolvedValueOnce(jsonResponse(policy, 422)),
    });
    await expect(resultAdapter.status({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "failed",
      ...failure,
    });
  });

  it("supports every text endpoint shape and its reference-image edit endpoint", async () => {
    const cases = [
      ["nano-banana-2", "fal-ai/nano-banana-2", "fal-ai/nano-banana-2/edit"],
      ["nano-banana-2.1", "google/nano-banana-2.1", "google/nano-banana-2.1/edit"],
      ["nano-banana-pro", "fal-ai/nano-banana-pro", "fal-ai/nano-banana-pro/edit"],
      [
        "seedream-4.5",
        "fal-ai/bytedance/seedream/v4.5/text-to-image",
        "fal-ai/bytedance/seedream/v4.5/edit",
      ],
      [
        "seedream-5-lite",
        "fal-ai/bytedance/seedream/v5/lite/text-to-image",
        "fal-ai/bytedance/seedream/v5/lite/edit",
      ],
      ["flux-2-pro", "fal-ai/flux-2-pro", "fal-ai/flux-2-pro/edit"],
      ["gpt-image-1.5", "fal-ai/gpt-image-1.5", "fal-ai/gpt-image-1.5/edit"],
      ["gpt-image-2", "openai/gpt-image-2", "openai/gpt-image-2/edit"],
      [
        "gpt-image-2.6-flare",
        "openai/gpt-image-2.6/flare/text-to-image",
        "openai/gpt-image-2.6/flare/edit",
      ],
      [
        "gpt-image-2.6-sunburst",
        "openai/gpt-image-2.6/sunburst/text-to-image",
        "openai/gpt-image-2.6/sunburst/edit",
      ],
      ["ideogram-4.5", "ideogram/v4.5", "ideogram/v4.5/edit"],
      ["flux-3-image", "blackforestlabs/flux-3/text-to-image", "blackforestlabs/flux-3/edit-image"],
    ] as const;

    for (const [model, endpoint, editEndpoint] of cases) {
      const fetchMock = createFetchMock().mockResolvedValueOnce(
        jsonResponse({ request_id: `${model}-request` }, 202),
      );
      const adapter = createFalOrdinaryImagesProviderAdapter({
        apiKey: "fal-secret",
        fetchImpl: fetchMock,
      });
      const task = taskForModel(model);
      const attempt = { ...ATTEMPT, providerEndpoint: endpoint };
      await expect(adapter.submit({ task, attempt })).resolves.toMatchObject({ kind: "accepted" });
      expect(fetchMock.mock.calls[0][0]).toBe(`https://queue.fal.run/${endpoint}`);

      const editFetchMock = createFetchMock().mockResolvedValueOnce(
        jsonResponse({ request_id: `${model}-edit-request` }, 202),
      );
      const editAdapter = createFalOrdinaryImagesProviderAdapter({
        apiKey: "fal-secret",
        fetchImpl: editFetchMock,
      });
      await expect(
        editAdapter.submit({
          task: taskForModel(model, ["https://img.berryon.ai/reference.png"]),
          attempt: { ...ATTEMPT, providerEndpoint: editEndpoint },
        }),
      ).resolves.toMatchObject({ kind: "accepted" });
      expect(editFetchMock.mock.calls[0][0]).toBe(`https://queue.fal.run/${editEndpoint}`);
      const editInput = JSON.parse(String(editFetchMock.mock.calls[0][1]?.body));
      if (model === "nano-banana-2.1") {
        for (const input of [JSON.parse(String(fetchMock.mock.calls[0][1]?.body)), editInput]) {
          expect(input).toMatchObject({
            num_images: 1,
            output_format: "png",
            thinking_level: "medium",
            enable_web_search: false,
            limit_generations: true,
          });
        }
      }
      if (model === "ideogram-4.5") {
        expect(editInput).toMatchObject({
          image_url: "https://img.berryon.ai/reference.png",
          edit_precision: "high",
          image_size: "auto",
          quality: "medium",
        });
        expect(editInput).not.toHaveProperty("image_urls");
      } else {
        expect(editInput).toHaveProperty("image_urls", ["https://img.berryon.ai/reference.png"]);
      }
    }
  });

  it("reads queue status then raw result and returns URL-only ProviderOutput values", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ status: "COMPLETED" }))
      .mockResolvedValueOnce(
        jsonResponse({
          images: [
            {
              url: "https://v3.fal.media/output.png",
              width: 1024,
              height: 1280,
              content_type: "image/png",
              bytes: "must not escape adapter",
            },
          ],
        }),
      );
    const adapter = createFalOrdinaryImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.status({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "succeeded",
      outputs: [
        {
          sourceUrl: "https://v3.fal.media/output.png",
          mediaType: "image",
          index: 0,
        },
      ],
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://queue.fal.run/fal-ai/bytedance/requests/request%2Fid%3Fprivate%3Dfalse/status?logs=0",
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      "https://queue.fal.run/fal-ai/bytedance/requests/request%2Fid%3Fprivate%3Dfalse",
    );
  });

  it("returns pending without fetching a result and can cancel", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ status: "IN_PROGRESS" }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const adapter = createFalOrdinaryImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.status({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "pending",
    });
    await expect(adapter.cancel({ task: TASK, attempt: ATTEMPT })).resolves.toBe("cancelled");
    expect(fetchMock.mock.calls[1][0]).toBe(
      "https://queue.fal.run/fal-ai/bytedance/requests/request%2Fid%3Fprivate%3Dfalse/cancel",
    );
    await expect(adapter.lookup({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "unsupported",
    });
  });

  it("fails closed on malformed status/result and preserves the response limit", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ status: "UNKNOWN" }))
      .mockResolvedValueOnce(jsonResponse({ status: "COMPLETED" }))
      .mockResolvedValueOnce(jsonResponse({ data: { images: [{ url: "https://x.test/a.png" }] } }))
      .mockResolvedValueOnce(new Response("x".repeat(FAL_MAX_RESPONSE_BYTES + 1), { status: 200 }));
    const adapter = createFalOrdinaryImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.status({ task: TASK, attempt: ATTEMPT })).rejects.toThrow(
      "invalid queue status",
    );
    await expect(adapter.status({ task: TASK, attempt: ATTEMPT })).rejects.toThrow(
      "invalid image result",
    );
    await expect(adapter.submit({ task: TASK, attempt: ATTEMPT })).rejects.toThrow(
      "response body is too large",
    );
  });

  it("rejects illegal provider, model, operation, and endpoint before network access", async () => {
    const fetchMock = createFetchMock();
    const adapter = createFalOrdinaryImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(
      adapter.submit({ task: { ...TASK, provider: "apimart" }, attempt: ATTEMPT }),
    ).rejects.toThrow("does not support this provider");
    await expect(
      adapter.submit({ task: taskForModel("unknown-model"), attempt: ATTEMPT }),
    ).rejects.toThrow("Unknown fal ordinary image model");
    await expect(
      adapter.submit({
        task: { ...TASK, requestPayload: { operation: "upscale", payload: {} } },
        attempt: ATTEMPT,
      }),
    ).rejects.toThrow("only accepts generate payloads");
    await expect(
      adapter.submit({ task: TASK, attempt: { ...ATTEMPT, providerEndpoint: "fal-ai/wrong" } }),
    ).rejects.toThrow("unsupported endpoint");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
