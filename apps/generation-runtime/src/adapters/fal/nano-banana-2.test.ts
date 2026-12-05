import { describe, expect, it, vi } from "vitest";
import { FAL_MAX_RESPONSE_BYTES } from "./http";
import { createFalNanoBanana2ProviderAdapter } from "./nano-banana-2";

const TASK = {
  taskId: "00000000-0000-4000-8000-000000000001",
  status: "running" as const,
  provider: "fal",
  providerModel: "nano-banana-2",
  requestPayload: {
    operation: "generate",
    metadata: { agent: { runId: "private" } },
    payload: {
      projectId: "project-private",
      prompt: "A ceramic cup",
      negativePrompt: "blur",
      model: "nano-banana-2",
      aspectRatio: "4:5",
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
  providerEndpoint: "fal-ai/nano-banana-2",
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

describe("fal nano-banana-2 provider adapter", () => {
  it("submits one raw POST with the fixed endpoint and reduced input", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      jsonResponse({ request_id: "fal-request-1" }, 202),
    );
    const adapter = createFalNanoBanana2ProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.submit({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "accepted",
      providerRequestId: "fal-request-1",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://queue.fal.run/fal-ai/nano-banana-2");
    expect(init?.method).toBe("POST");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(new Headers(init?.headers).get("authorization")).toBe("Key fal-secret");
    expect(JSON.parse(String(init?.body))).toEqual({
      prompt: "A ceramic cup",
      num_images: 2,
      aspect_ratio: "4:5",
      resolution: "2K",
      output_format: "png",
      limit_generations: true,
    });
  });

  it("lets a submit transport failure escape after exactly one call", async () => {
    const fetchMock = createFetchMock().mockRejectedValueOnce(new Error("network secret"));
    const adapter = createFalNanoBanana2ProviderAdapter({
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
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      new Response("provider details", { status }),
    );
    const adapter = createFalNanoBanana2ProviderAdapter({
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
    const policy = { detail: "The request was rejected by the content checker" };
    const failure = {
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "errors.provider.contentPolicy",
    };

    const submitAdapter = createFalNanoBanana2ProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: createFetchMock().mockResolvedValueOnce(jsonResponse(policy, 422)),
    });
    await expect(submitAdapter.submit({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "rejected",
      retryable: false,
      ...failure,
    });

    const statusAdapter = createFalNanoBanana2ProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: createFetchMock().mockResolvedValueOnce(jsonResponse(policy, 422)),
    });
    await expect(statusAdapter.status({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "failed",
      ...failure,
    });

    const resultAdapter = createFalNanoBanana2ProviderAdapter({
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

  it("reads queue status and then only URL/scalar result fields", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ status: "COMPLETED" }))
      .mockResolvedValueOnce(
        jsonResponse({
          images: [
            {
              url: "https://v3.fal.media/output.png",
              content_type: "image/png",
              width: 1024,
              height: 1280,
            },
          ],
          unexpectedBinaryLikeField: "must not escape adapter",
        }),
      );
    const adapter = createFalNanoBanana2ProviderAdapter({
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
      "https://queue.fal.run/fal-ai/nano-banana-2/requests/request%2Fid%3Fprivate%3Dfalse/status?logs=0",
    );
    expect(fetchMock.mock.calls[0][1]?.method).toBe("GET");
    expect(fetchMock.mock.calls[1][0]).toBe(
      "https://queue.fal.run/fal-ai/nano-banana-2/requests/request%2Fid%3Fprivate%3Dfalse",
    );
  });

  it("does not mistake an SDK-wrapped result for the raw result body", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ status: "COMPLETED" }))
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            images: [{ url: "https://v3.fal.media/already-wrapped.png" }],
          },
        }),
      );
    const adapter = createFalNanoBanana2ProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.status({ task: TASK, attempt: ATTEMPT })).rejects.toThrow(
      "invalid image result",
    );
  });

  it("returns pending for an in-queue response", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(jsonResponse({ status: "IN_QUEUE" }));
    const adapter = createFalNanoBanana2ProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.status({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "pending",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("cancels with one authenticated PUT and exposes lookup as unsupported", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(new Response(null, { status: 204 }));
    const adapter = createFalNanoBanana2ProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.cancel({ task: TASK, attempt: ATTEMPT })).resolves.toBe("cancelled");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://queue.fal.run/fal-ai/nano-banana-2/requests/request%2Fid%3Fprivate%3Dfalse/cancel",
    );
    expect(fetchMock.mock.calls[0][1]?.method).toBe("PUT");
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get("authorization")).toBe(
      "Key fal-secret",
    );
    await expect(adapter.lookup({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "unsupported",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails closed on an oversized response body", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      new Response("x".repeat(FAL_MAX_RESPONSE_BYTES + 1), { status: 200 }),
    );
    const adapter = createFalNanoBanana2ProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.submit({ task: TASK, attempt: ATTEMPT })).rejects.toThrow(
      "response body is too large",
    );
  });

  it("rejects tasks outside the fixed capability allowlist before network access", async () => {
    const fetchMock = createFetchMock();
    const adapter = createFalNanoBanana2ProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    for (const task of [
      { ...TASK, provider: "apimart" },
      { ...TASK, providerModel: "nano-banana-pro" },
    ]) {
      await expect(adapter.submit({ task, attempt: ATTEMPT })).rejects.toThrow(
        "does not support this task",
      );
    }
    await expect(
      adapter.submit({
        task: TASK,
        attempt: { ...ATTEMPT, providerEndpoint: "fal-ai/nano-banana-2/edit" },
      }),
    ).rejects.toThrow("does not support this task");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("passes the first canary's reference-image rejection through the core builder", async () => {
    const fetchMock = createFetchMock();
    const adapter = createFalNanoBanana2ProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(
      adapter.submit({
        task: {
          ...TASK,
          requestPayload: {
            operation: "generate",
            payload: {
              prompt: "Edit this",
              model: "nano-banana-2",
              aspectRatio: "1:1",
              imageSize: "1K",
              numberOfImages: 1,
              referenceImages: ["https://example.com/input.png"],
            },
          },
        },
        attempt: ATTEMPT,
      }),
    ).rejects.toThrow("text-to-image only");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
