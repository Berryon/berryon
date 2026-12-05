import { describe, expect, it, vi } from "vitest";
import { FAL_MAX_RESPONSE_BYTES } from "./http";
import { createFalToolImagesProviderAdapter } from "./tool-images";

const UPSCALE_TASK = {
  taskId: "00000000-0000-4000-8000-000000000011",
  status: "running" as const,
  provider: "fal",
  providerModel: "fal-ai/seedvr/upscale/image",
  requestPayload: {
    operation: "upscale",
    payload: {
      imageData: "https://assets.example.test/source.png?signature=private",
      upscaleFactor: "x4",
    },
  },
  stateVersion: 1,
  cancellationRequestedAt: null,
};

const UPSCALE_ATTEMPT = {
  attemptId: "00000000-0000-4000-8000-000000000012",
  attemptNumber: 1,
  submissionKey: "submission-key",
  providerEndpoint: "fal-ai/seedvr/upscale/image",
  inputFingerprint: "a".repeat(64),
  providerRequestId: "upscale/request?private=false",
  providerDeadlineAt: "2099-01-01T00:00:00.000Z",
  pollCount: 0,
};

const BG_REMOVE_TASK = {
  ...UPSCALE_TASK,
  taskId: "00000000-0000-4000-8000-000000000021",
  providerModel: "bria-rmbg-2.0",
  requestPayload: {
    operation: "bg_remove",
    payload: { imageData: "https://img.berryon.ai/source.png" },
  },
};

const BG_REMOVE_ATTEMPT = {
  ...UPSCALE_ATTEMPT,
  attemptId: "00000000-0000-4000-8000-000000000022",
  providerEndpoint: "fal-ai/bria/background/remove",
  providerRequestId: "bg/request",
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

describe("fal image tool provider adapter", () => {
  it("submits tagged upscale once with the legacy SeedVR input", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      jsonResponse({ request_id: "fal-upscale-1" }, 202),
    );
    const adapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.submit({ task: UPSCALE_TASK, attempt: UPSCALE_ATTEMPT })).resolves.toEqual(
      {
        kind: "accepted",
        providerRequestId: "fal-upscale-1",
      },
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://queue.fal.run/fal-ai/seedvr/upscale/image");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      image_url: "https://assets.example.test/source.png?signature=private",
      upscale_mode: "factor",
      upscale_factor: 4,
      output_format: "png",
    });
  });

  it("submits tagged background removal with an uploaded URL and its separate endpoint", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      jsonResponse({ request_id: "fal-bg-1" }, 202),
    );
    const adapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(
      adapter.submit({ task: BG_REMOVE_TASK, attempt: BG_REMOVE_ATTEMPT }),
    ).resolves.toEqual({ kind: "accepted", providerRequestId: "fal-bg-1" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("https://queue.fal.run/fal-ai/bria/background/remove");
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      image_url: "https://img.berryon.ai/source.png",
    });
  });

  it("maps the legacy x2 upscale factor to the numeric provider input", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      jsonResponse({ request_id: "fal-upscale-x2" }, 202),
    );
    const adapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(
      adapter.submit({
        task: {
          ...UPSCALE_TASK,
          requestPayload: {
            operation: "upscale",
            payload: {
              imageData: "https://assets.example.test/source.png",
              upscaleFactor: "x2",
            },
          },
        },
        attempt: UPSCALE_ATTEMPT,
      }),
    ).resolves.toEqual({ kind: "accepted", providerRequestId: "fal-upscale-x2" });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      upscale_mode: "factor",
      upscale_factor: 2,
      output_format: "png",
    });
  });

  it.each([
    [400, false],
    [429, true],
  ])("classifies HTTP %i submission rejection as retryable=%s", async (status, retryable) => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      new Response("provider details", { status }),
    );
    const adapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.submit({ task: UPSCALE_TASK, attempt: UPSCALE_ATTEMPT })).resolves.toEqual(
      { kind: "rejected", retryable },
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("preserves sanitized content-policy failures from submit, status, and result responses", async () => {
    const policy = { detail: [{ url: "https://docs.fal.ai/errors#content_policy_violation" }] };
    const failure = {
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "errors.provider.contentPolicy",
    };

    const submitAdapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: createFetchMock().mockResolvedValueOnce(jsonResponse(policy, 422)),
    });
    await expect(
      submitAdapter.submit({ task: UPSCALE_TASK, attempt: UPSCALE_ATTEMPT }),
    ).resolves.toEqual({ kind: "rejected", retryable: false, ...failure });

    const statusAdapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: createFetchMock().mockResolvedValueOnce(jsonResponse(policy, 422)),
    });
    await expect(
      statusAdapter.status({ task: UPSCALE_TASK, attempt: UPSCALE_ATTEMPT }),
    ).resolves.toEqual({ kind: "failed", ...failure });

    const resultAdapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: createFetchMock()
        .mockResolvedValueOnce(jsonResponse({ status: "COMPLETED" }))
        .mockResolvedValueOnce(jsonResponse(policy, 422)),
    });
    await expect(
      resultAdapter.status({ task: UPSCALE_TASK, attempt: UPSCALE_ATTEMPT }),
    ).resolves.toEqual({ kind: "failed", ...failure });
  });

  it("does not retry a submit transport failure", async () => {
    const fetchMock = createFetchMock().mockRejectedValueOnce(new Error("network secret"));
    const adapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.submit({ task: UPSCALE_TASK, attempt: UPSCALE_ATTEMPT })).rejects.toThrow(
      "fal request transport failed",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("polls the upscale queue and returns only the result URL", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ status: "COMPLETED" }))
      .mockResolvedValueOnce(
        jsonResponse({ image: { url: "https://v3.fal.media/upscaled.png", width: 2048 } }),
      );
    const adapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.status({ task: UPSCALE_TASK, attempt: UPSCALE_ATTEMPT })).resolves.toEqual(
      {
        kind: "succeeded",
        outputs: [{ sourceUrl: "https://v3.fal.media/upscaled.png", mediaType: "image", index: 0 }],
      },
    );
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://queue.fal.run/fal-ai/seedvr/requests/upscale%2Frequest%3Fprivate%3Dfalse/status?logs=0",
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      "https://queue.fal.run/fal-ai/seedvr/requests/upscale%2Frequest%3Fprivate%3Dfalse",
    );
  });

  it("polls background removal and supports the image result shape", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ status: "COMPLETED" }))
      .mockResolvedValueOnce(jsonResponse({ image: { url: "https://img.berryon.ai/result.png" } }));
    const adapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(
      adapter.status({ task: BG_REMOVE_TASK, attempt: BG_REMOVE_ATTEMPT }),
    ).resolves.toEqual({
      kind: "succeeded",
      outputs: [{ sourceUrl: "https://img.berryon.ai/result.png", mediaType: "image", index: 0 }],
    });
  });

  it("returns pending without fetching a result for an in-queue response", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(jsonResponse({ status: "IN_QUEUE" }));
    const adapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.status({ task: UPSCALE_TASK, attempt: UPSCALE_ATTEMPT })).resolves.toEqual(
      {
        kind: "pending",
      },
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    { name: "missing image", result: {} },
    { name: "missing url", result: { image: {} } },
    { name: "empty url", result: { image: { url: "" } } },
    { name: "unsafe url", result: { image: { url: "javascript:alert(1)" } } },
  ])("fails closed when the provider result has a $name", async ({ result }) => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ status: "COMPLETED" }))
      .mockResolvedValueOnce(jsonResponse(result));
    const adapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.status({ task: UPSCALE_TASK, attempt: UPSCALE_ATTEMPT })).rejects.toThrow(
      "invalid image result",
    );
  });

  it.each([
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
    "not-a-url",
    "file:///tmp/input.png",
    "javascript:alert(1)",
  ])("rejects unsafe or raw-base64 input before the single POST: %s", async (imageData) => {
    const fetchMock = createFetchMock();
    const adapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(
      adapter.submit({
        task: {
          ...UPSCALE_TASK,
          requestPayload: { operation: "upscale", payload: { imageData, upscaleFactor: "x2" } },
        },
        attempt: UPSCALE_ATTEMPT,
      }),
    ).rejects.toThrow("uploaded HTTPS resource URL");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires a tagged operation and matches it to the provider model", async () => {
    const fetchMock = createFetchMock();
    const adapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(
      adapter.submit({
        task: { ...UPSCALE_TASK, requestPayload: { imageData: "https://example.test/image.png" } },
        attempt: UPSCALE_ATTEMPT,
      }),
    ).rejects.toThrow("tagged operation");
    await expect(
      adapter.submit({
        task: {
          ...UPSCALE_TASK,
          requestPayload: {
            operation: "bg_remove",
            payload: { imageData: "https://example.test/image.png" },
          },
        },
        attempt: UPSCALE_ATTEMPT,
      }),
    ).rejects.toThrow("does not match");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cancels once and leaves lookup unsupported", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(new Response(null, { status: 204 }));
    const adapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(
      adapter.cancel({ task: BG_REMOVE_TASK, attempt: BG_REMOVE_ATTEMPT }),
    ).resolves.toBe("cancelled");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://queue.fal.run/fal-ai/bria/requests/bg%2Frequest/cancel",
    );
    await expect(
      adapter.lookup({ task: BG_REMOVE_TASK, attempt: BG_REMOVE_ATTEMPT }),
    ).resolves.toEqual({
      kind: "unsupported",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails closed on an oversized provider response", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      new Response("x".repeat(FAL_MAX_RESPONSE_BYTES + 1), { status: 200 }),
    );
    const adapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.submit({ task: UPSCALE_TASK, attempt: UPSCALE_ATTEMPT })).rejects.toThrow(
      "response body is too large",
    );
  });

  it("rejects unsupported provider/model/endpoint combinations before network access", async () => {
    const fetchMock = createFetchMock();
    const adapter = createFalToolImagesProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(
      adapter.submit({ task: { ...UPSCALE_TASK, provider: "apimart" }, attempt: UPSCALE_ATTEMPT }),
    ).rejects.toThrow("does not support this task");
    await expect(
      adapter.submit({
        task: { ...UPSCALE_TASK, providerModel: "other" },
        attempt: UPSCALE_ATTEMPT,
      }),
    ).rejects.toThrow("does not support this task");
    await expect(
      adapter.submit({
        task: UPSCALE_TASK,
        attempt: { ...UPSCALE_ATTEMPT, providerEndpoint: "fal-ai/other" },
      }),
    ).rejects.toThrow("does not support this task");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
