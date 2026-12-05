import type { GenerationAdapterKind } from "@repo/generation-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PreparedAttempt, WorkflowTaskRecord } from "../../workflow/contracts";
import { createProviderRouter } from "../provider-router";

const adapters: [GenerationAdapterKind, string][] = [
  ["apimart-image", "v1/images/generations"],
  ["apimart-decompose", "v1/images/generations"],
  ["apimart-video", "v1/videos/generations"],
  ["apimart-midjourney", "v1/midjourney/generations"],
];

function input(adapterKind: GenerationAdapterKind, endpoint: string, body = {}) {
  const task: WorkflowTaskRecord = {
    taskId: "task",
    status: "running",
    provider: "apimart",
    providerModel: "compiled-model",
    requestPayload: { executionSpec: { version: 1, adapterKind, endpoint, input: body } },
    stateVersion: 1,
    cancellationRequestedAt: null,
  };
  const attempt: PreparedAttempt = {
    attemptId: "attempt",
    attemptNumber: 1,
    submissionKey: "submission",
    providerEndpoint: endpoint,
    inputFingerprint: "a".repeat(64),
    providerRequestId: "provider-task",
    providerDeadlineAt: "2099-01-01T00:00:00.000Z",
    pollCount: 0,
  };
  return { task, attempt };
}

function fakeTimeoutClock() {
  vi.useFakeTimers();
  return vi.spyOn(AbortSignal, "timeout").mockImplementation((delay) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException("private URL", "TimeoutError")), delay);
    return controller.signal;
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe.each(adapters)("%s submission transport", (adapterKind, endpoint) => {
  it.each([
    ["TimeoutError", "timeout", "ApimartTimeoutError"],
    ["TypeError", "transport_error", "ApimartTransportError"],
  ])("preserves %s as a sanitized error before headers", async (name, reason, errorName) => {
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      const error = new Error("provider body with private URL");
      error.name = name;
      throw error;
    });
    vi.stubGlobal("fetch", fetchImpl);
    const router = createProviderRouter({ apimartApiKey: "test" });
    const error = await router
      .submit(input(adapterKind, endpoint))
      .catch((error: unknown) => error);
    expect(error).toMatchObject({ name: errorName, reason });
    expect(String(error)).not.toContain("private URL");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("accepts a 16-second POST but keeps the GET budget at 15 seconds", async () => {
    const timeout = fakeTimeoutClock();
    const fetchImpl = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), {
            once: true,
          });
          setTimeout(
            () => resolve(Response.json({ data: [{ task_id: "accepted-late" }] })),
            16_000,
          );
        }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const router = createProviderRouter({ apimartApiKey: "test" });
    const submitted = router.submit(input(adapterKind, endpoint));
    await vi.advanceTimersByTimeAsync(16_000);
    await expect(submitted).resolves.toEqual({
      kind: "accepted",
      providerRequestId: "accepted-late",
    });
    expect(timeout).toHaveBeenNthCalledWith(1, 60_000);
    const status = expect(router.status(input(adapterKind, endpoint))).rejects.toMatchObject({
      name: "ApimartTimeoutError",
      reason: "timeout",
    });
    await vi.advanceTimersByTimeAsync(15_000);
    await status;
    expect(timeout).toHaveBeenNthCalledWith(2, 15_000);
    expect(fetchImpl.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
  });

  it("classifies a response-body timeout without exposing response or URL details", async () => {
    fakeTimeoutClock();
    const fetchImpl = vi.fn<typeof fetch>(
      async (_url, init) =>
        new Response(
          new ReadableStream({
            start(controller) {
              init?.signal?.addEventListener("abort", () => controller.error(init.signal?.reason), {
                once: true,
              });
            },
          }),
        ),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const router = createProviderRouter({ apimartApiKey: "test" });
    const submitted = router.submit(input(adapterKind, endpoint)).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(60_000);
    const error = await submitted;
    expect(error).toMatchObject({ name: "ApimartTimeoutError", reason: "timeout" });
    expect(String(error)).not.toContain("private URL");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it.each([500, 502, 503, 504, 408])(
    "keeps HTTP %i ambiguous with a single POST",
    async (status) => {
      const fetchImpl = vi.fn<typeof fetch>(
        async () => new Response("private provider error", { status }),
      );
      vi.stubGlobal("fetch", fetchImpl);
      const router = createProviderRouter({ apimartApiKey: "test" });
      await expect(router.submit(input(adapterKind, endpoint))).resolves.toEqual({
        kind: "ambiguous",
        reason: "transport_error",
      });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    },
  );

  it.each([400, 401, 402, 403, 422, 425, 429])(
    "preserves explicit HTTP %i rejection without resubmission",
    async (status) => {
      const fetchImpl = vi.fn<typeof fetch>(
        async () =>
          new Response("private provider body and https://signed.example/secret", { status }),
      );
      vi.stubGlobal("fetch", fetchImpl);
      const router = createProviderRouter({ apimartApiKey: "test" });
      await expect(router.submit(input(adapterKind, endpoint))).resolves.toEqual({
        kind: "rejected",
        retryable: status === 425 || status === 429,
        errorCode: "provider_rejected",
        errorMessage: `APIMart rejected submission (HTTP ${status})`,
      });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    },
  );

  it("distinguishes an API code from HTTP status without exposing the body", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      Response.json({ code: 403, message: "private provider response" }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const router = createProviderRouter({ apimartApiKey: "test" });
    await expect(router.submit(input(adapterKind, endpoint))).resolves.toEqual({
      kind: "rejected",
      retryable: false,
      errorCode: "provider_rejected",
      errorMessage: "APIMart rejected submission (API 403)",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("adds only a trusted callback on supported endpoints", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      Response.json({ data: [{ task_id: "accepted" }] }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const webhookUrl = vi.fn(async () => "https://runtime.example/callback?signed=trusted");
    const router = createProviderRouter({ apimartApiKey: "test", apimartWebhookUrl: webhookUrl });
    const submission = input(adapterKind, endpoint, {
      model: "compiled",
      webhook: "https://untrusted.example",
    });
    await router.submit(submission);
    const body = JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body));
    if (adapterKind === "apimart-midjourney") {
      expect(body).not.toHaveProperty("webhook");
      expect(webhookUrl).not.toHaveBeenCalled();
    } else {
      expect(body.webhook).toBe("https://runtime.example/callback?signed=trusted");
      expect(webhookUrl).toHaveBeenCalledWith(submission);
    }
    expect(
      (submission.task.requestPayload as { executionSpec: { input: { webhook: string } } })
        .executionSpec.input.webhook,
    ).toBe("https://untrusted.example");
  });
});

it("does not attach a callback to video edits or trust a supplied callback when disabled", async () => {
  const fetchImpl = vi.fn<typeof fetch>(async () =>
    Response.json({ data: [{ task_id: "accepted" }] }),
  );
  vi.stubGlobal("fetch", fetchImpl);
  const webhookUrl = vi.fn(async () => "https://runtime.example/callback");
  const router = createProviderRouter({ apimartApiKey: "test", apimartWebhookUrl: webhookUrl });
  await router.submit(
    input("apimart-video", "v1/videos/generations", {
      video_url: "https://cdn.example/video.mp4",
      webhook: "https://untrusted.example",
    }),
  );
  expect(webhookUrl).not.toHaveBeenCalled();
  await createProviderRouter({ apimartApiKey: "test" }).submit(
    input("apimart-image", "v1/images/generations", { webhook: "https://untrusted.example" }),
  );
  for (const [, init] of fetchImpl.mock.calls) {
    expect(JSON.parse(String(init?.body))).not.toHaveProperty("webhook");
  }
});
