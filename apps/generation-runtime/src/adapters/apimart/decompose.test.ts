import { describe, expect, it, vi } from "vitest";
import {
  buildApimartSeedreamLayerizeSubmission,
  createApimartSeedreamLayerizeProviderAdapter,
  parseApimartSeedreamLayerizeTaskStatus,
  SEEDREAM_LAYERIZE_PROVIDER_MODEL,
} from "./decompose";
import { APIMART_IMAGE_GENERATIONS_ENDPOINT } from "./images";

const TASK = {
  taskId: "00000000-0000-4000-8000-000000000031",
  status: "running" as const,
  provider: "apimart",
  providerModel: SEEDREAM_LAYERIZE_PROVIDER_MODEL,
  requestPayload: {
    operation: "decompose",
    payload: {
      imageUrl: "https://img.berryon.ai/source.png?signature=private",
      mode: "fast" as const,
    },
  },
  stateVersion: 1,
  cancellationRequestedAt: null,
};

const ATTEMPT = {
  attemptId: "00000000-0000-4000-8000-000000000032",
  attemptNumber: 1,
  submissionKey: "submission-key",
  providerEndpoint: APIMART_IMAGE_GENERATIONS_ENDPOINT,
  inputFingerprint: "a".repeat(64),
  providerRequestId: "task/id?private=false",
  providerDeadlineAt: "2099-01-01T00:00:00.000Z",
  pollCount: 0,
};

function taskForMode(mode: "fast" | "quality") {
  return {
    ...TASK,
    requestPayload: {
      operation: "decompose" as const,
      payload: { imageUrl: "https://img.berryon.ai/source.png?signature=private", mode },
    },
  };
}

function jsonResponse(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("APIMart Seedream 5 Pro Layerize ProviderPort", () => {
  it.each([
    ["fast", "1K"],
    ["quality", "2K"],
  ] as const)("builds the documented %s request", (mode, size) => {
    expect(buildApimartSeedreamLayerizeSubmission(taskForMode(mode))).toEqual({
      endpoint: "v1/images/generations",
      input: {
        model: "seedream-5-0-pro",
        image_urls: ["https://img.berryon.ai/source.png?signature=private"],
        layer_decomposition: true,
        size,
        output_format: "jpeg",
        nsfw_check: true,
      },
    });
  });

  it("preserves URL-to-layer index alignment before sorting by z_index", () => {
    expect(
      parseApimartSeedreamLayerizeTaskStatus(
        {
          data: {
            status: "completed",
            result: {
              images: [
                {
                  url: [
                    "https://upload.apimart.ai/subject.png",
                    "https://upload.apimart.ai/background.png",
                  ],
                  layers: [
                    {
                      z_index: 2,
                      name: "Product",
                      description: "Foreground product",
                      bounding_box: { normalized: [100, 200, 900, 1000] },
                    },
                    { z_index: 0 },
                  ],
                },
              ],
            },
          },
        },
        "fast",
      ),
    ).toEqual({
      kind: "succeeded",
      outputs: [
        {
          sourceUrl: "https://upload.apimart.ai/background.png",
          mediaType: "image",
          index: 0,
          layerMetadata: {
            layerType: "background",
            layerIndex: 0,
            decompositionStrategy: "seedream-layerize",
            processingMode: "fast",
            bbox: { x: 0, y: 0, w: 1, h: 1 },
          },
        },
        {
          sourceUrl: "https://upload.apimart.ai/subject.png",
          mediaType: "image",
          index: 1,
          layerMetadata: {
            layerType: "subject",
            layerIndex: 1,
            decompositionStrategy: "seedream-layerize",
            processingMode: "fast",
            bbox: { x: 0.1, y: 0.2, w: 0.8, h: 0.8 },
            name: "Product",
            description: "Foreground product",
          },
        },
      ],
    });
  });

  it("fails closed when provider arrays or subject placement metadata are invalid", () => {
    for (const image of [
      { url: ["https://upload.apimart.ai/background.png"], layers: [] },
      {
        url: ["https://upload.apimart.ai/background.png", "https://upload.apimart.ai/subject.png"],
        layers: [{ z_index: 0 }, { z_index: 1, bounding_box: { normalized: [0, 0, 0, 10] } }],
      },
    ]) {
      expect(
        parseApimartSeedreamLayerizeTaskStatus(
          { data: { status: "completed", result: { images: [image] } } },
          "fast",
        ),
      ).toEqual({
        kind: "failed",
        errorCode: "provider_result_invalid",
        errorMessage: "APIMart returned an invalid layerize result",
      });
    }
  });

  it("submits and polls through the APIMart task API without retrying the POST", async () => {
    const fetchMock = vi
      .fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(
        jsonResponse({ code: 200, data: [{ status: "submitted", task_id: "task-123" }] }),
      )
      .mockResolvedValueOnce(jsonResponse({ code: 200, data: { status: "processing" } }));
    const adapter = createApimartSeedreamLayerizeProviderAdapter({
      apiKey: "secret",
      fetchImpl: fetchMock,
    });

    await expect(adapter.submit({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "accepted",
      providerRequestId: "task-123",
    });
    await expect(adapter.status({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "pending",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.apimart.ai/v1/images/generations");
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get("authorization")).toBe(
      "Bearer secret",
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      "https://api.apimart.ai/v1/tasks/task%2Fid%3Fprivate%3Dfalse?language=zh",
    );
  });

  it("rejects unsafe inputs and mismatched capability tuples before network access", async () => {
    const fetchMock = vi.fn();
    const adapter = createApimartSeedreamLayerizeProviderAdapter({
      apiKey: "secret",
      fetchImpl: fetchMock,
    });
    await expect(
      adapter.submit({
        task: {
          ...TASK,
          requestPayload: {
            operation: "decompose",
            payload: { imageUrl: "file:///tmp/source.png", mode: "fast" },
          },
        },
        attempt: ATTEMPT,
      }),
    ).rejects.toThrow("safe HTTP(S) URL");
    await expect(
      adapter.submit({
        task: { ...TASK, provider: "fal" },
        attempt: ATTEMPT,
      }),
    ).rejects.toThrow("does not support task");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
