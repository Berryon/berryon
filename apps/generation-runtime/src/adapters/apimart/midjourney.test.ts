import { describe, expect, it, vi } from "vitest";
import type { ProviderStatusObservation } from "../../workflow/contracts";
import {
  APIMART_MIDJOURNEY_GENERATIONS_ENDPOINT,
  createApimartMidjourneyProviderAdapter,
  parseApimartMidjourneyTaskStatus,
} from "./midjourney";

type FetchMock = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const TASK_ID = "00000000-0000-4000-8000-000000000001";
const ATTEMPT_ID = "00000000-0000-4000-8000-000000000002";

function task(providerModel: string, requestPayload: unknown, provider = "apimart") {
  return {
    taskId: TASK_ID,
    status: "running" as const,
    provider,
    providerModel,
    requestPayload,
    stateVersion: 1,
    cancellationRequestedAt: null,
  };
}

function attempt(
  providerRequestId: string | null = null,
  endpoint = APIMART_MIDJOURNEY_GENERATIONS_ENDPOINT,
) {
  return {
    attemptId: ATTEMPT_ID,
    attemptNumber: 1,
    submissionKey: "stable-submission-key",
    providerEndpoint: endpoint,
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

function payload(model: string, overrides: Record<string, unknown> = {}) {
  return {
    operation: "generate",
    payload: {
      prompt: "a quiet product still life --ar 1:1",
      negativePrompt: "blur",
      model,
      aspectRatio: "4:5",
      imageSize: model === "midjourney-v7" ? "1K" : "2K",
      numberOfImages: 4,
      ...overrides,
    },
  };
}

function adapter(fetchMock: ReturnType<typeof vi.fn<FetchMock>>) {
  return createApimartMidjourneyProviderAdapter({
    apiKey: "apimart-test-key",
    fetchImpl: fetchMock,
    requestTimeoutMs: 1_000,
  });
}

describe("APIMart Midjourney ProviderPort", () => {
  it.each([
    ["midjourney-v8.2", "8.2", true],
    ["midjourney-v8.1", "8.1", true],
    ["midjourney-v7", "7", false],
  ] as const)("maps %s with fixed fast generation semantics", async (model, version, hd) => {
    const fetchMock = vi
      .fn<FetchMock>()
      .mockResolvedValue(
        jsonResponse({ data: [{ status: "submitted", task_id: `${model}-task` }] }),
      );
    const result = await adapter(fetchMock).submit({
      task: task(
        model,
        payload(model, {
          imageSize: hd ? "2K" : "1K",
          ...(hd ? { midjourneyOptions: { hd: true } } : {}),
        }),
      ),
      attempt: attempt(),
    });
    expect(result).toEqual({ kind: "accepted", providerRequestId: `${model}-task` });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.apimart.ai/v1/midjourney/generations");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer apimart-test-key");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      prompt: "a quiet product still life --ar 1:1",
      negative_prompt: "blur",
      size: "4:5",
      version,
      speed: "fast",
      ...(hd ? { hd: true } : {}),
    });
    expect(JSON.parse(String(init?.body))).not.toHaveProperty("n");
  });

  it("preserves reference URL, strength, raw, HD, and stylize flags", async () => {
    const fetchMock = vi
      .fn<FetchMock>()
      .mockResolvedValue(jsonResponse({ data: [{ task_id: "flags" }] }));
    await adapter(fetchMock).submit({
      task: task(
        "midjourney-v8.2",
        payload("midjourney-v8.2", {
          midjourneyOptions: { hd: true, raw: true, referenceStrength: 1.6, stylize: 750 },
          referenceImages: ["https://img.berryon.ai/reference.png"],
        }),
      ),
      attempt: attempt(),
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      size: "4:5",
      image_urls: ["https://img.berryon.ai/reference.png"],
      iw: 1.6,
      hd: true,
      raw: true,
      stylize: 750,
    });
  });

  it("accepts the media preparation marker on tagged generation tasks", async () => {
    const fetchMock = vi
      .fn<FetchMock>()
      .mockResolvedValue(jsonResponse({ data: [{ task_id: "prepared" }] }));
    const requestPayload = {
      ...payload("midjourney-v7"),
      inputPreparation: "media-v1" as const,
    };
    await expect(
      adapter(fetchMock).submit({
        task: task("midjourney-v7", requestPayload),
        attempt: attempt(),
      }),
    ).resolves.toEqual({ kind: "accepted", providerRequestId: "prepared" });
  });

  it("performs one POST with no internal retry", async () => {
    const fetchMock = vi.fn<FetchMock>().mockRejectedValue(new Error("connection reset"));
    await expect(
      adapter(fetchMock).submit({
        task: task("midjourney-v7", payload("midjourney-v7")),
        attempt: attempt(),
      }),
    ).rejects.toMatchObject({ name: "ApimartTransportError", reason: "transport_error" });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const rejectedFetch = vi
      .fn<FetchMock>()
      .mockResolvedValue(new Response("busy", { status: 429 }));
    await expect(
      adapter(rejectedFetch).submit({
        task: task("midjourney-v7", payload("midjourney-v7")),
        attempt: attempt(),
      }),
    ).resolves.toEqual({
      kind: "rejected",
      retryable: true,
      errorCode: "provider_rejected",
      errorMessage: "APIMart rejected submission (HTTP 429)",
    });
    expect(rejectedFetch).toHaveBeenCalledTimes(1);
  });

  it("uses one status GET and returns exactly four scalar URLs", async () => {
    const fetchMock = vi.fn<FetchMock>().mockResolvedValue(
      jsonResponse({
        data: {
          status: "completed",
          result: {
            images: [
              { url: ["https://upload.apimart.ai/0.png"] },
              { url: ["https://upload.apimart.ai/1.png"] },
              { url: ["https://upload.apimart.ai/2.png"] },
              { url: ["https://upload.apimart.ai/3.png"] },
            ],
          },
        },
      }),
    );
    const result = await adapter(fetchMock).status({
      task: task("midjourney-v7", payload("midjourney-v7")),
      attempt: attempt("provider/task?1"),
    });
    expect(result).toEqual({
      kind: "succeeded",
      outputs: [0, 1, 2, 3].map((index) => ({
        sourceUrl: `https://upload.apimart.ai/${index}.png`,
        mediaType: "image",
        index,
      })),
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://api.apimart.ai/v1/tasks/provider%2Ftask%3F1?language=zh",
    );
    expect(fetchMock.mock.calls[0][1]?.method).toBe("GET");
  });

  it("fails closed for a grid or any non-four result", () => {
    expect(
      parseApimartMidjourneyTaskStatus({
        data: {
          status: "completed",
          result: { images: [{ url: ["https://cdn.example.com/grid.png"] }] },
        },
      }),
    ).toEqual({
      kind: "failed",
      errorCode: "provider_result_invalid",
      errorMessage: expect.stringContaining("grid slicing is unsupported"),
    });
    expect(
      parseApimartMidjourneyTaskStatus({
        data: {
          status: "completed",
          result: {
            images: [0, 1, 2, 3, 4].map((index) => ({
              url: [`https://cdn.example.com/${index}.png`],
            })),
          },
        },
      }),
    ).toMatchObject({ kind: "failed", errorCode: "provider_result_invalid" });
  });

  it.each([
    ["pending", { kind: "pending" }],
    ["failed", { kind: "failed", errorCode: "provider_failed", errorMessage: "quota" }],
    [
      "cancelled",
      {
        kind: "failed",
        errorCode: "provider_cancelled",
        errorMessage: "APIMart Midjourney task was cancelled",
      },
    ],
    [
      "mystery",
      {
        kind: "failed",
        errorCode: "provider_status_unknown",
        errorMessage: "APIMart Midjourney task returned unknown status: mystery",
      },
    ],
  ] as const)("parses %s status", (status, expected: ProviderStatusObservation) => {
    expect(
      parseApimartMidjourneyTaskStatus({ data: { status, error: { message: "quota" } } }),
    ).toMatchObject(expected);
  });

  it("maps the observed APIMart task safety rejection", () => {
    expect(
      parseApimartMidjourneyTaskStatus({
        data: {
          status: "failed",
          error: { message: "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。" },
        },
      }),
    ).toEqual({
      kind: "failed",
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "errors.provider.contentPolicy",
    });
  });

  it("does not claim lookup or cancellation capability", async () => {
    const fetchMock = vi.fn<FetchMock>();
    const input = {
      task: task("midjourney-v7", payload("midjourney-v7")),
      attempt: attempt("provider-task"),
    };
    const provider = adapter(fetchMock);
    await expect(provider.lookup(input)).resolves.toEqual({ kind: "unsupported" });
    await expect(provider.cancel(input)).resolves.toBe("not_supported");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects unsafe references and invalid provider inputs before network access", async () => {
    const fetchMock = vi.fn<FetchMock>();
    const provider = adapter(fetchMock);
    const cases = [
      { task: task("midjourney-v7", payload("midjourney-v7"), "fal") },
      { task: task("unknown-model", payload("unknown-model")) },
      { task: task("midjourney-v7", { operation: "upscale", payload: {} }) },
      { task: task("midjourney-v7", payload("midjourney-v7", { referenceImages: ["abc123"] })) },
      {
        task: task(
          "midjourney-v7",
          payload("midjourney-v7", { referenceImages: ["data:image/png;base64,AAAA"] }),
        ),
      },
      { task: task("midjourney-v7", payload("midjourney-v7", { numberOfImages: 1 })) },
      {
        task: task("midjourney-v7", payload("midjourney-v7", { midjourneyOptions: { hd: true } })),
      },
      { task: task("midjourney-v8.2", payload("midjourney-v8.2", { imageSize: "2K" })) },
      {
        task: task(
          "midjourney-v8.2",
          payload("midjourney-v8.2", { midjourneyOptions: { stylize: 1001 } }),
        ),
      },
    ];
    for (const input of cases) {
      await expect(provider.submit({ task: input.task, attempt: attempt() })).rejects.toThrow();
    }
    await expect(
      provider.submit({
        task: task("midjourney-v7", payload("midjourney-v7")),
        attempt: attempt(null, "v1/images/generations"),
      }),
    ).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
