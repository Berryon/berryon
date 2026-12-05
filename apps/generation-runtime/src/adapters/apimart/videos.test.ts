import { VIDEO_MODEL_REGISTRY } from "@repo/shared";
import { describe, expect, it, vi } from "vitest";
import type { PreparedAttempt, WorkflowTaskRecord } from "../../workflow/contracts";
import {
  APIMART_VIDEO_GENERATIONS_ENDPOINT,
  APIMART_VIDEO_MODEL_CONFIGS,
  createApimartVideosProviderAdapter,
  parseApimartVideoTaskStatus,
} from "./videos";

const TASK_ID = "00000000-0000-4000-8000-000000000201";
const TASK: WorkflowTaskRecord = {
  taskId: TASK_ID,
  status: "running",
  provider: "apimart",
  providerModel: "veo-3.1-fast-generate-preview",
  requestPayload: {
    operation: "video_generate",
    payload: {
      prompt: "a paper boat crossing a moonlit lake",
      model: "veo-3.1-fast-generate-preview",
      aspectRatio: "16:9",
      duration: 4,
    },
  },
  stateVersion: 1,
  cancellationRequestedAt: null,
};

const ATTEMPT: PreparedAttempt = {
  attemptId: "00000000-0000-4000-8000-000000000202",
  attemptNumber: 1,
  submissionKey: "submission-key",
  providerEndpoint: APIMART_VIDEO_GENERATIONS_ENDPOINT,
  inputFingerprint: "a".repeat(64),
  providerRequestId: "apimart/task/1",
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

function generationTask(model: string, payload: Record<string, unknown> = {}): WorkflowTaskRecord {
  return {
    ...TASK,
    providerModel: model,
    requestPayload: {
      operation: "video_generate",
      payload: {
        prompt: "a paper boat crossing a moonlit lake",
        model,
        aspectRatio: "16:9",
        duration: 5,
        ...payload,
      },
    },
  };
}

describe("APIMart video ProviderPort adapter", () => {
  it("submits 30-second Seedance 2.5 text video and rejects unsupported duration/reference input", async () => {
    const fetchMock = createFetchMock().mockResolvedValue(
      jsonResponse({ data: [{ task_id: "seedance25" }] }),
    );
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });
    await expect(
      adapter.submit({ task: generationTask("seedance-2.5", { duration: 30 }), attempt: ATTEMPT }),
    ).resolves.toMatchObject({ kind: "accepted" });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      model: "seedance-2.5",
      duration: 30,
      resolution: "720p",
      size: "16:9",
      generate_audio: true,
    });
    for (const payload of [
      { duration: 31 },
      { duration: 3 },
      { referenceImages: ["https://example.com/photo.jpg"] },
    ]) {
      await expect(
        adapter.submit({ task: generationTask("seedance-2.5", payload), attempt: ATTEMPT }),
      ).rejects.toThrow();
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("submits Seedance 2.5 Flash at 480p and rejects 1080p, draft, and references", async () => {
    const fetchMock = createFetchMock().mockResolvedValue(
      jsonResponse({ data: [{ task_id: "seedance-flash" }] }),
    );
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });
    await expect(
      adapter.submit({
        task: generationTask("seedance-2-5-flash", {
          duration: 4,
          resolution: "480p",
          aspectRatio: "auto",
          generateAudio: false,
        }),
        attempt: ATTEMPT,
      }),
    ).resolves.toMatchObject({ kind: "accepted" });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      model: "seedance-2-5-flash",
      prompt: "a paper boat crossing a moonlit lake",
      duration: 4,
      resolution: "480p",
      size: "adaptive",
      generate_audio: false,
    });
    for (const payload of [
      { resolution: "1080p" },
      { resolution: "4k" },
      { resolution: "2k" },
      { duration: 3 },
      { duration: 31 },
      { duration: -1 },
      { referenceImages: ["https://example.com/photo.jpg"] },
      { draft: true },
      { draft_task_id: "draft-1" },
    ]) {
      await expect(
        adapter.submit({ task: generationTask("seedance-2-5-flash", payload), attempt: ATTEMPT }),
      ).rejects.toThrow();
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("allows generateAudio on stored payloads and maps an explicit silent request", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "silent-task" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "audible-task" }] }));
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });

    await adapter.submit({
      task: generationTask("seedance-2.0", { aspectRatio: "16:9", generateAudio: false }),
      attempt: ATTEMPT,
    });
    await adapter.submit({
      task: generationTask("seedance-2.0", { aspectRatio: "16:9", generateAudio: true }),
      attempt: ATTEMPT,
    });

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      model: "doubao-seedance-2.0",
      generate_audio: false,
    });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toMatchObject({
      model: "doubao-seedance-2.0",
      generate_audio: true,
    });

    await expect(
      adapter.submit({
        task: generationTask("seedance-2.0", { generateAudio: "no" }),
        attempt: ATTEMPT,
      }),
    ).rejects.toThrow("audio must be a boolean");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("maps server-issued private-avatar asset refs as reference image_urls", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      jsonResponse({ data: [{ task_id: "asset-task" }] }),
    );
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });
    const assets = ["asset://asset-a", "asset://asset-b"];

    await expect(
      adapter.submit({
        task: generationTask("seedance-2.0", {
          aspectRatio: "9:16",
          referenceAssets: assets,
          resolution: "480p",
        }),
        attempt: ATTEMPT,
      }),
    ).resolves.toMatchObject({ kind: "accepted" });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      image_urls: assets,
      model: "doubao-seedance-2.0",
    });

    await expect(
      adapter.submit({
        task: generationTask("seedance-2.0", {
          aspectRatio: "9:16",
          referenceAssets: ["https://img.example/not-an-asset.png"],
        }),
        attempt: ATTEMPT,
      }),
    ).rejects.toThrow("asset:// reference");
    await expect(
      adapter.submit({
        task: generationTask("seedance-2.0", {
          aspectRatio: "9:16",
          referenceAssets: assets,
          referenceImages: ["https://img.example/uploaded.png"],
        }),
        attempt: ATTEMPT,
      }),
    ).rejects.toThrow("cannot be combined");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("submits the compiled execution spec when present, preserving silent audio", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      jsonResponse({ data: [{ task_id: "spec-task" }] }),
    );
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });
    const input = {
      model: "doubao-seedance-2.0",
      prompt: "a quiet gallery walk",
      duration: 4,
      size: "9:16",
      resolution: "480p",
      generate_audio: false,
    };
    const task: WorkflowTaskRecord = {
      ...generationTask("seedance-2.0"),
      requestPayload: {
        operation: "video_generate",
        payload: { prompt: "ignored", model: "seedance-2.0", aspectRatio: "16:9", duration: 5 },
        executionSpec: {
          version: 1,
          adapterKind: "apimart-video",
          endpoint: APIMART_VIDEO_GENERATIONS_ENDPOINT,
          input,
        },
      },
    };

    await expect(adapter.submit({ task, attempt: ATTEMPT })).resolves.toEqual({
      kind: "accepted",
      providerRequestId: "spec-task",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual(input);
  });

  it.each([
    [
      "veo-3.1-fast-generate-preview",
      { model: "veo3.1-fast-official", aspect_ratio: "16:9", resolution: "720p" },
    ],
    [
      "veo-3.1-generate-preview",
      { model: "veo3.1-quality-official", aspect_ratio: "16:9", resolution: "720p" },
    ],
    ["kling-v3-pro", { model: "kling-v3", aspect_ratio: "16:9", mode: "pro" }],
    [
      "seedance-v1.5-pro",
      { model: "doubao-seedance-1-5-pro", aspect_ratio: "16:9", resolution: "720p", audio: true },
    ],
    [
      "seedance-2.0",
      { model: "doubao-seedance-2.0", size: "adaptive", resolution: "720p", generate_audio: true },
    ],
    [
      "seedance-2.0-fast",
      {
        model: "doubao-seedance-2.0-fast",
        size: "adaptive",
        resolution: "720p",
        generate_audio: true,
      },
    ],
    ["happy-horse", { model: "happyhorse-1.0", size: "16:9", resolution: "1080P" }],
  ] as const)("builds the text request for %s", async (model, expected) => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      jsonResponse({ data: [{ task_id: `${model}-task` }] }, 200),
    );
    const adapter = createApimartVideosProviderAdapter({
      apiKey: "apimart-secret",
      fetchImpl: fetchMock,
    });

    await expect(
      adapter.submit({
        task: generationTask(model, {
          aspectRatio: model.startsWith("seedance-2") ? "auto" : "16:9",
        }),
        attempt: ATTEMPT,
      }),
    ).resolves.toEqual({ kind: "accepted", providerRequestId: `${model}-task` });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.apimart.ai/v1/videos/generations");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer apimart-secret");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      prompt: expect.any(String),
      duration: 5,
      ...expected,
    });
  });

  it("maps the VI05 audio switch onto the APIMart audio field and defaults it on", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "audio-off" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "audio-on" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "audio-default" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "audio-v15" }] }));
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });

    await adapter.submit({
      task: generationTask("seedance-2.0", { audio: false }),
      attempt: ATTEMPT,
    });
    await adapter.submit({
      task: generationTask("seedance-2.0", { audio: true }),
      attempt: ATTEMPT,
    });
    await adapter.submit({ task: generationTask("seedance-2.0"), attempt: ATTEMPT });
    await adapter.submit({
      task: generationTask("seedance-v1.5-pro", { audio: false }),
      attempt: ATTEMPT,
    });

    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(bodies[0].generate_audio).toBe(false);
    expect(bodies[1].generate_audio).toBe(true);
    expect(bodies[2].generate_audio).toBe(true);
    expect(bodies[3].audio).toBe(false);
    expect(bodies[3].generate_audio).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("rejects audio for models without a provider audio field and non-boolean audio before submit", async () => {
    const fetchMock = createFetchMock();
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });

    await expect(
      adapter.submit({
        task: generationTask("veo-3.1-fast-generate-preview", { audio: true }),
        attempt: ATTEMPT,
      }),
    ).rejects.toThrow("audio is not supported for this video model");
    await expect(
      adapter.submit({
        task: generationTask("veo-3.1-fast-generate-preview", { audio: false }),
        attempt: ATTEMPT,
      }),
    ).rejects.toThrow("audio is not supported for this video model");
    await expect(
      adapter.submit({
        task: generationTask("seedance-2.0", { audio: "false" }),
        attempt: ATTEMPT,
      }),
    ).rejects.toThrow("audio must be a boolean");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps reference, first-image, and start/end shapes without uploading media", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "reference-task" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "first-task" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "frames-task" }] }));
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });

    await adapter.submit({
      task: generationTask("seedance-2.0", {
        referenceImages: [
          "https://img.example/reference.png",
          "https://img.example/reference-2.png",
        ],
        aspectRatio: "16:9",
        resolution: "1080p",
      }),
      attempt: ATTEMPT,
    });
    await adapter.submit({
      task: generationTask("kling-v3-pro", { startImage: "https://img.example/start.png" }),
      attempt: ATTEMPT,
    });
    await adapter.submit({
      task: generationTask("seedance-2.0", {
        videoInputMode: "start-end",
        startImage: "https://img.example/start.png",
        endImage: "https://img.example/end.png",
      }),
      attempt: ATTEMPT,
    });

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      image_urls: ["https://img.example/reference.png", "https://img.example/reference-2.png"],
      resolution: "1080p",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toMatchObject({
      image_urls: ["https://img.example/start.png"],
    });
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toMatchObject({
      image_with_roles: [
        { url: "https://img.example/start.png", role: "first_frame" },
        { url: "https://img.example/end.png", role: "last_frame" },
      ],
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("builds Happy Horse video_edit with URL-only media", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      jsonResponse({ data: [{ task_id: "edit-task" }] }),
    );
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });
    const task: WorkflowTaskRecord = {
      ...TASK,
      providerModel: "happy-horse",
      requestPayload: {
        projectId: "project-private",
        prompt: "make the horse run through the meadow",
        model: "happy-horse",
        videoUrl: "https://video.example/input.mp4",
        inputDuration: 8,
        inputWidth: 1280,
        inputHeight: 720,
        referenceImages: ["https://img.example/style.png"],
        resolution: "720p",
      },
    };

    await expect(adapter.submit({ task, attempt: ATTEMPT })).resolves.toEqual({
      kind: "accepted",
      providerRequestId: "edit-task",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      model: "happyhorse-1.0",
      prompt: "make the horse run through the meadow",
      video_url: "https://video.example/input.mp4",
      resolution: "720P",
      image_urls: ["https://img.example/style.png"],
    });
  });

  it.each([
    ["pending", { data: { status: "processing" } }, { kind: "pending" }],
    [
      "success",
      {
        data: {
          status: "completed",
          result: { videos: [{ url: "https://video.example/out.mp4" }] },
        },
      },
      {
        kind: "succeeded",
        outputs: [{ sourceUrl: "https://video.example/out.mp4", mediaType: "video", index: 0 }],
      },
    ],
    [
      "failure",
      { data: { status: "failed", error: { message: "provider rejected the prompt" } } },
      {
        kind: "failed",
        errorCode: "provider_failed",
        errorMessage: "provider rejected the prompt",
      },
    ],
    [
      "cancelled",
      { data: { status: "cancelled" } },
      {
        kind: "failed",
        errorCode: "provider_cancelled",
        errorMessage: "APIMart task was cancelled",
      },
    ],
    [
      "unknown",
      { data: { status: "mysterious" } },
      {
        kind: "failed",
        errorCode: "provider_status_unknown",
        errorMessage: "APIMart task returned unknown status: mysterious",
      },
    ],
  ] as const)("maps %s status without downloading the result", async (_name, fixture, expected) => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(jsonResponse(fixture));
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });

    await expect(adapter.status({ task: TASK, attempt: ATTEMPT })).resolves.toEqual(expected);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://api.apimart.ai/v1/tasks/apimart%2Ftask%2F1?language=zh",
    );
  });

  it("maps the observed APIMart task safety rejection", () => {
    expect(
      parseApimartVideoTaskStatus({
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

  it("fails closed on base64 media before the only submit side effect", async () => {
    const fetchMock = createFetchMock();
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });

    await expect(
      adapter.submit({
        task: generationTask("seedance-2.0", { referenceImages: ["iVBORw0KGgoAAAANSUhEUg"] }),
        attempt: ATTEMPT,
      }),
    ).rejects.toThrow("referenceImages[0] must be an HTTP(S) URL");
    await expect(
      adapter.submit({
        task: {
          ...TASK,
          providerModel: "happy-horse",
          requestPayload: {
            prompt: "edit",
            videoUrl: "data:video/mp4;base64,AAAA",
            model: "happy-horse",
          },
        },
        attempt: ATTEMPT,
      }),
    ).rejects.toThrow("videoUrl must be an HTTP(S) URL");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never retries a submit transport error and classifies explicit HTTP rejection once", async () => {
    const transportFetch = createFetchMock().mockRejectedValueOnce(new Error("network ambiguity"));
    const transportAdapter = createApimartVideosProviderAdapter({
      apiKey: "secret",
      fetchImpl: transportFetch,
    });
    await expect(transportAdapter.submit({ task: TASK, attempt: ATTEMPT })).rejects.toThrow(
      "APIMart video submission transport failed",
    );
    expect(transportFetch).toHaveBeenCalledTimes(1);

    const rejectionFetch = createFetchMock().mockResolvedValueOnce(
      new Response("rejected", { status: 429 }),
    );
    const rejectionAdapter = createApimartVideosProviderAdapter({
      apiKey: "secret",
      fetchImpl: rejectionFetch,
    });
    await expect(rejectionAdapter.submit({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "rejected",
      retryable: true,
      errorCode: "provider_rejected",
      errorMessage: "APIMart rejected submission (HTTP 429)",
    });
    expect(rejectionFetch).toHaveBeenCalledTimes(1);
  });

  it("enforces provider, model, operation, and endpoint allowlists and has no cancel path", async () => {
    const fetchMock = createFetchMock();
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });

    await expect(
      adapter.submit({ task: { ...TASK, provider: "fal" }, attempt: ATTEMPT }),
    ).rejects.toThrow();
    await expect(
      adapter.submit({ task: generationTask("unknown-model"), attempt: ATTEMPT }),
    ).rejects.toThrow();
    await expect(
      adapter.submit({
        task: { ...TASK, requestPayload: { operation: "generate", payload: {} } },
        attempt: ATTEMPT,
      }),
    ).rejects.toThrow("unsupported APIMart video operation");
    await expect(
      adapter.submit({ task: TASK, attempt: { ...ATTEMPT, providerEndpoint: "v1/videos/wrong" } }),
    ).rejects.toThrow();
    await expect(adapter.cancel({ task: TASK, attempt: ATTEMPT })).resolves.toBe("not_supported");
    await expect(adapter.lookup({ task: TASK, attempt: ATTEMPT })).resolves.toEqual({
      kind: "unsupported",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("builds MiniMax H3 text, frame, and reference requests and rejects mixed input", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "h3-text" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "h3-first" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "h3-frames" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "h3-refs" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "h3-768" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "h3-15" }] }));
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });
    const references = Array.from({ length: 9 }, (_, index) => `https://img.example/${index}.png`);

    await adapter.submit({
      task: generationTask("minimax-h3", { duration: 5, aspectRatio: "21:9" }),
      attempt: ATTEMPT,
    });
    await adapter.submit({
      task: generationTask("minimax-h3", { startImage: "https://img.example/start.png" }),
      attempt: ATTEMPT,
    });
    await adapter.submit({
      task: generationTask("minimax-h3", {
        videoInputMode: "start-end",
        startImage: "https://img.example/start.png",
        endImage: "https://img.example/end.png",
      }),
      attempt: ATTEMPT,
    });
    await adapter.submit({
      task: generationTask("minimax-h3", { referenceImages: references, resolution: "2k" }),
      attempt: ATTEMPT,
    });
    await adapter.submit({
      task: generationTask("minimax-h3", { duration: 4, resolution: "768p" }),
      attempt: ATTEMPT,
    });

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      model: "MiniMax-H3",
      prompt: "a paper boat crossing a moonlit lake",
      duration: 5,
      aspect_ratio: "21:9",
      resolution: "2K",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toMatchObject({
      first_frame_image: "https://img.example/start.png",
      resolution: "2K",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body)).image_urls).toBeUndefined();
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toMatchObject({
      first_frame_image: "https://img.example/start.png",
      last_frame_image: "https://img.example/end.png",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[3][1]?.body))).toMatchObject({
      image_urls: references,
      resolution: "2K",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[4][1]?.body))).toMatchObject({
      duration: 4,
      resolution: "768P",
    });

    for (const payload of [
      { duration: 3 },
      { duration: 16 },
      {
        startImage: "https://img.example/start.png",
        referenceImages: ["https://img.example/ref.png"],
      },
    ]) {
      await expect(
        adapter.submit({ task: generationTask("minimax-h3", payload), attempt: ATTEMPT }),
      ).rejects.toThrow();
    }
    await expect(
      adapter.submit({
        task: generationTask("minimax-h3", { duration: 15, resolution: "768p" }),
        attempt: ATTEMPT,
      }),
    ).resolves.toMatchObject({ kind: "accepted" });
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it("builds Grok Imagine Video 1.5 requests and keeps frame fields off the wire", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "grok-text" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "grok-short" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "grok-long" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "grok-refs" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "grok-empty" }] }))
      .mockResolvedValueOnce(jsonResponse({ data: [{ task_id: "grok-first" }] }));
    const adapter = createApimartVideosProviderAdapter({ apiKey: "secret", fetchImpl: fetchMock });

    await adapter.submit({
      task: generationTask("grok-imagine-video-1.5", { duration: undefined, resolution: "1080p" }),
      attempt: ATTEMPT,
    });
    await adapter.submit({
      task: generationTask("grok-imagine-video-1.5", { duration: 1, aspectRatio: "3:2" }),
      attempt: ATTEMPT,
    });
    await adapter.submit({
      task: generationTask("grok-imagine-video-1.5", { duration: 15, resolution: "720p" }),
      attempt: ATTEMPT,
    });
    await adapter.submit({
      task: generationTask("grok-imagine-video-1.5", {
        referenceImages: ["https://img.example/ref.png"],
      }),
      attempt: ATTEMPT,
    });
    await adapter.submit({
      task: generationTask("grok-imagine-video-1.5", { referenceImages: [] }),
      attempt: ATTEMPT,
    });
    await adapter.submit({
      task: generationTask("grok-imagine-video-1.5", {
        startImage: "https://img.example/start.png",
      }),
      attempt: ATTEMPT,
    });

    const textBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(textBody).toEqual({
      model: "grok-imagine-video-1.5",
      prompt: "a paper boat crossing a moonlit lake",
      duration: 8,
      aspect_ratio: "16:9",
      resolution: "1080p",
    });
    expect(textBody.image_urls).toBeUndefined();
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get("x-apimart-response-version")).toBe(
      null,
    );
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toMatchObject({
      duration: 1,
      aspect_ratio: "3:2",
      resolution: "480p",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toMatchObject({
      duration: 15,
      resolution: "720p",
    });
    expect(JSON.parse(String(fetchMock.mock.calls[3][1]?.body))).toMatchObject({
      image_urls: ["https://img.example/ref.png"],
    });
    expect(JSON.parse(String(fetchMock.mock.calls[4][1]?.body)).image_urls).toBeUndefined();
    expect(JSON.parse(String(fetchMock.mock.calls[5][1]?.body))).toMatchObject({
      image_urls: ["https://img.example/start.png"],
    });
    expect(JSON.parse(String(fetchMock.mock.calls[5][1]?.body)).first_frame_image).toBeUndefined();

    for (const payload of [
      { duration: 0 },
      { duration: 16 },
      { startImage: "https://img.example/start.png", endImage: "https://img.example/end.png" },
      { referenceImages: ["http://img.example/ref.png"] },
    ]) {
      await expect(
        adapter.submit({
          task: generationTask("grok-imagine-video-1.5", payload),
          attempt: ATTEMPT,
        }),
      ).rejects.toThrow();
    }
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });
});

describe("shared audio capability alignment", () => {
  it("keeps VIDEO_MODEL_REGISTRY.supportsAudio in sync with the APIMart audio field", () => {
    for (const [model, config] of Object.entries(APIMART_VIDEO_MODEL_CONFIGS)) {
      const shared = VIDEO_MODEL_REGISTRY[model as keyof typeof VIDEO_MODEL_REGISTRY];
      expect(shared).toBeDefined();
      expect(shared.supportsAudio === true).toBe(Boolean(config.audioField));
    }
  });
});
