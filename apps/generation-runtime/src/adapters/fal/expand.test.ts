import { describe, expect, it, vi } from "vitest";
import type { WorkflowTaskRecord } from "../../workflow/contracts";
import {
  buildExpandGeometry,
  buildFalExpandInput,
  buildFalExpandSubmission,
  buildFluxOutpaintInput,
  createFalExpandProviderAdapter,
  FLUX_OUTPAINT_ENDPOINT,
  getExpandMargins,
  parseFalExpandResult,
} from "./expand";

const TASK: WorkflowTaskRecord = {
  taskId: "00000000-0000-4000-8000-000000000011",
  status: "running",
  provider: "fal",
  providerModel: FLUX_OUTPAINT_ENDPOINT,
  requestPayload: {
    operation: "expand",
    payload: {
      imageData: "https://assets.example.test/source.png?signature=private",
      prompt: "Extend the sky",
      sourceWidth: 1000,
      sourceHeight: 800,
      targetWidth: 1400,
      targetHeight: 1000,
      offsetX: 200,
      offsetY: 100,
    },
  },
  stateVersion: 1,
  cancellationRequestedAt: null,
};

const ATTEMPT = {
  attemptId: "00000000-0000-4000-8000-000000000012",
  attemptNumber: 1,
  submissionKey: "submission-key",
  providerEndpoint: FLUX_OUTPAINT_ENDPOINT,
  inputFingerprint: "a".repeat(64),
  providerRequestId: "expand/request?private=false",
  providerDeadlineAt: "2099-01-01T00:00:00.000Z",
  pollCount: 0,
};

const TASK_PAYLOAD = (TASK.requestPayload as { payload: Record<string, unknown> }).payload;

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function createFetchMock() {
  return vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
}

describe("fal expand geometry and input", () => {
  it("reproduces the old geometry when decoded dimensions equal declared dimensions", () => {
    const geometry = buildExpandGeometry({
      sourceWidth: 1000,
      sourceHeight: 800,
      targetWidth: 1400,
      targetHeight: 1000,
      offsetX: 200,
      offsetY: 100,
    });

    expect(geometry).toEqual({
      actualWidth: 1000,
      actualHeight: 800,
      targetWidth: 1400,
      targetHeight: 1000,
      offsetX: 200,
      offsetY: 100,
    });
    expect(getExpandMargins(geometry)).toEqual({
      left: 200,
      right: 200,
      top: 100,
      bottom: 100,
    });
  });

  it("scales target and offsets to decoded source dimensions", () => {
    expect(
      buildExpandGeometry({
        sourceWidth: 1000,
        sourceHeight: 800,
        targetWidth: 1400,
        targetHeight: 1000,
        offsetX: 200,
        offsetY: 100,
        actualWidth: 500,
        actualHeight: 400,
      }),
    ).toEqual({
      actualWidth: 500,
      actualHeight: 400,
      targetWidth: 700,
      targetHeight: 500,
      offsetX: 100,
      offsetY: 50,
    });
  });

  it.each([
    {
      name: "source does not fit horizontally",
      input: {
        sourceWidth: 1000,
        sourceHeight: 800,
        targetWidth: 1000,
        targetHeight: 1000,
        offsetX: 1,
        offsetY: 0,
      },
      message: "Source image must fit inside expanded canvas",
    },
    {
      name: "target is too large",
      input: {
        sourceWidth: 1,
        sourceHeight: 1,
        targetWidth: 5000,
        targetHeight: 5000,
        offsetX: 0,
        offsetY: 0,
      },
      message: "Expanded image exceeds the maximum output size",
    },
    {
      name: "negative offset",
      input: {
        sourceWidth: 10,
        sourceHeight: 10,
        targetWidth: 20,
        targetHeight: 20,
        offsetX: -1,
        offsetY: 0,
      },
      message: "integer >= 0",
    },
  ])("rejects $name", ({ input, message }) => {
    expect(() => buildExpandGeometry(input)).toThrow(message);
  });

  it("builds the exact Flux outpaint input", () => {
    expect(
      buildFluxOutpaintInput("https://assets.example.test/source.png", {
        left: 120,
        right: 220,
        top: 40,
        bottom: 80,
      }),
    ).toEqual({
      image_url: "https://assets.example.test/source.png",
      expand_left: 120,
      expand_right: 220,
      expand_top: 40,
      expand_bottom: 80,
      auto_crop: false,
      enable_safety_checker: true,
      output_format: "jpeg",
    });
  });

  it("classifies a direct URL as ready for submission", () => {
    expect(buildFalExpandSubmission(TASK)).toEqual({
      kind: "ready",
      endpoint: FLUX_OUTPAINT_ENDPOINT,
      input: {
        image_url: "https://assets.example.test/source.png?signature=private",
        expand_left: 200,
        expand_right: 200,
        expand_top: 100,
        expand_bottom: 100,
        auto_crop: false,
        enable_safety_checker: true,
        output_format: "jpeg",
      },
      geometry: {
        actualWidth: 1000,
        actualHeight: 800,
        targetWidth: 1400,
        targetHeight: 1000,
        offsetX: 200,
        offsetY: 100,
      },
      inputPreparation: {
        kind: "direct-url",
        url: "https://assets.example.test/source.png?signature=private",
      },
    });
  });

  it.each(["data:image/png;base64,AAAA", "AAAA"])("rejects inline input", (imageData) => {
    expect(() =>
      buildFalExpandSubmission({
        ...TASK,
        requestPayload: { operation: "expand", payload: { ...TASK_PAYLOAD, imageData } },
      }),
    ).toThrow("uploaded HTTPS resource URL");
  });

  it("supports an integration-provided decoded source size", () => {
    const submission = buildFalExpandSubmission(TASK, {
      actualWidth: 500,
      actualHeight: 400,
    });

    expect(submission).toMatchObject({
      kind: "ready",
      geometry: {
        actualWidth: 500,
        actualHeight: 400,
        targetWidth: 700,
        targetHeight: 500,
        offsetX: 100,
        offsetY: 50,
      },
      input: {
        expand_left: 100,
        expand_right: 100,
        expand_top: 50,
        expand_bottom: 50,
      },
    });
  });

  it("requires a URL after an upload has completed", () => {
    expect(() =>
      buildFalExpandInput(
        "data:image/png;base64,AAAA",
        buildExpandGeometry({
          sourceWidth: 10,
          sourceHeight: 10,
          targetWidth: 20,
          targetHeight: 20,
          offsetX: 0,
          offsetY: 0,
        }),
      ),
    ).toThrow("uploaded HTTPS resource URL");
  });
});

describe("fal expand provider adapter", () => {
  it("submits once with the deterministic Flux input", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      jsonResponse({ request_id: "fal-expand-1" }, 202),
    );
    const adapter = createFalExpandProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.submit({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "accepted",
      providerRequestId: "fal-expand-1",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`https://queue.fal.run/${FLUX_OUTPAINT_ENDPOINT}`);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      image_url: "https://assets.example.test/source.png?signature=private",
      expand_left: 200,
      expand_right: 200,
      expand_top: 100,
      expand_bottom: 100,
      auto_crop: false,
      enable_safety_checker: true,
      output_format: "jpeg",
    });
  });

  it("submits the prepared source with geometry scaled to its actual dimensions", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      jsonResponse({ request_id: "fal-expand-scaled" }, 202),
    );
    const adapter = createFalExpandProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });
    const task: WorkflowTaskRecord = {
      ...TASK,
      requestPayload: {
        operation: "expand",
        inputPreparation: "media-v1",
        payload: {
          ...TASK_PAYLOAD,
          imageData: "https://img.berryon.ai/generation-prepared/task/attempt/0",
          actualWidth: 500,
          actualHeight: 400,
        },
      },
    };

    await expect(adapter.submit({ task, attempt: ATTEMPT })).resolves.toEqual({
      kind: "accepted",
      providerRequestId: "fal-expand-scaled",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      image_url: "https://img.berryon.ai/generation-prepared/task/attempt/0",
      expand_left: 100,
      expand_right: 100,
      expand_top: 50,
      expand_bottom: 50,
      auto_crop: false,
      enable_safety_checker: true,
      output_format: "jpeg",
    });
  });

  it("does not POST base64 and exposes the upload requirement", async () => {
    const fetchMock = createFetchMock();
    const adapter = createFalExpandProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });
    const task = {
      ...TASK,
      requestPayload: {
        operation: "expand",
        payload: { ...TASK_PAYLOAD, imageData: "AAAA" },
      },
    };

    await expect(adapter.submit({ task, attempt: ATTEMPT })).rejects.toThrow(
      "uploaded HTTPS resource URL",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [400, false],
    [429, true],
  ])("classifies HTTP %i submission rejection as retryable=%s", async (status, retryable) => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(new Response("rejected", { status }));
    const adapter = createFalExpandProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.submit({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "rejected",
      retryable,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("preserves a content policy rejection without exposing provider text", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      jsonResponse(
        { detail: [{ type: "content_policy_violation", msg: "raw provider text" }] },
        422,
      ),
    );
    const adapter = createFalExpandProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.submit({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "rejected",
      retryable: false,
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "errors.provider.contentPolicy",
    });
  });

  it("polls pending and completed results with image dimensions", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ status: "IN_QUEUE" }))
      .mockResolvedValueOnce(jsonResponse({ status: "COMPLETED" }))
      .mockResolvedValueOnce(
        jsonResponse({
          images: [{ url: "https://v3.fal.media/expanded.png", width: 1400, height: 1000 }],
        }),
      );
    const adapter = createFalExpandProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.status({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "pending",
    });
    await expect(adapter.status({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "succeeded",
      outputs: [
        {
          sourceUrl: "https://v3.fal.media/expanded.png",
          mediaType: "image",
          index: 0,
          width: 1400,
          height: 1000,
        },
      ],
    });
    expect(fetchMock.mock.calls[1][0]).toBe(
      "https://queue.fal.run/fal-ai/flux-2-pro/requests/expand%2Frequest%3Fprivate%3Dfalse/status?logs=0",
    );
    expect(fetchMock.mock.calls[2][0]).toBe(
      "https://queue.fal.run/fal-ai/flux-2-pro/requests/expand%2Frequest%3Fprivate%3Dfalse",
    );
  });

  it("cancels once and leaves lookup unsupported", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(new Response(null, { status: 204 }));
    const adapter = createFalExpandProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.cancel({ task: TASK, attempt: ATTEMPT })).resolves.toBe("cancelled");
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://queue.fal.run/fal-ai/flux-2-pro/requests/expand%2Frequest%3Fprivate%3Dfalse/cancel",
    );
    await expect(adapter.lookup({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "unsupported",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails closed for malformed results and does not retry transport failures", async () => {
    const resultFetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ status: "COMPLETED" }))
      .mockResolvedValueOnce(jsonResponse({ images: [{ url: "javascript:alert(1)" }] }));
    const resultAdapter = createFalExpandProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: resultFetchMock,
    });
    await expect(resultAdapter.status({ task: TASK, attempt: ATTEMPT })).rejects.toThrow(
      "invalid image result",
    );

    const transportFetchMock = createFetchMock().mockRejectedValueOnce(new Error("network secret"));
    const transportAdapter = createFalExpandProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: transportFetchMock,
    });
    await expect(transportAdapter.submit({ task: TASK, attempt: ATTEMPT })).rejects.toThrow(
      "fal request transport failed",
    );
    expect(transportFetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects unsupported task tuples before network access", async () => {
    const fetchMock = createFetchMock();
    const adapter = createFalExpandProviderAdapter({
      apiKey: "fal-secret",
      fetchImpl: fetchMock,
    });

    await expect(
      adapter.submit({ task: { ...TASK, provider: "apimart" }, attempt: ATTEMPT }),
    ).rejects.toThrow("does not support this task");
    await expect(
      adapter.submit({ task: TASK, attempt: { ...ATTEMPT, providerEndpoint: "fal-ai/other" } }),
    ).rejects.toThrow("unsupported endpoint");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("parses the singular provider image result shape", () => {
    expect(parseFalExpandResult({ image: { url: "https://v3.fal.media/expanded.png" } })).toEqual({
      sourceUrl: "https://v3.fal.media/expanded.png",
      mediaType: "image",
      index: 0,
    });
  });
});
