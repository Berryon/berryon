import { describe, expect, it, vi } from "vitest";
import type { PreparedAttempt, WorkflowTaskRecord } from "../../workflow/contracts";
import {
  createFalBriaLayerizeProviderAdapter,
  createFalExpandProviderAdapter,
  createFalNanoBanana2ProviderAdapter,
  createFalOrdinaryImagesProviderAdapter,
  createFalToolImagesProviderAdapter,
} from "./index";

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const failed = {
  kind: "failed",
  errorCode: "provider_generation_failed",
  errorMessage: "fal provider could not complete generation",
};

describe.each([
  {
    name: "ordinary",
    create: createFalOrdinaryImagesProviderAdapter,
    kind: "fal-image",
    endpoint: "fal-ai/nano-banana-2",
  },
  {
    name: "expand",
    create: createFalExpandProviderAdapter,
    kind: "fal-expand",
    endpoint: "fal-ai/flux-2-pro/outpaint",
  },
  {
    name: "tools",
    create: createFalToolImagesProviderAdapter,
    kind: "fal-tool-image",
    endpoint: "fal-ai/seedvr/upscale/image",
  },
  {
    name: "Bria",
    create: createFalBriaLayerizeProviderAdapter,
    kind: "fal-decompose",
    endpoint: "bria/ad-delayer",
  },
  {
    name: "legacy nano",
    create: createFalNanoBanana2ProviderAdapter,
    kind: "fal-image",
    endpoint: "fal-ai/nano-banana-2",
  },
])("$name recovery contract", ({ create, kind, endpoint }) => {
  const task: WorkflowTaskRecord = {
    taskId: "task",
    status: "running",
    provider: "fal",
    providerModel: "nano-banana-2",
    stateVersion: 1,
    cancellationRequestedAt: null,
    requestPayload: {
      operation: "generate",
      payload: { prompt: "A cup", aspectRatio: "1:1", imageSize: "1K", numberOfImages: 1 },
      executionSpec: { version: 1, adapterKind: kind, endpoint, input: { prompt: "A cup" } },
    },
  };
  const attempt: PreparedAttempt = {
    attemptId: "attempt",
    attemptNumber: 1,
    submissionKey: "key",
    providerEndpoint: endpoint,
    inputFingerprint: "a".repeat(64),
    providerRequestId: "request-id",
    providerDeadlineAt: "2099-01-01T00:00:00.000Z",
    pollCount: 0,
  };

  it("awaits and encodes the per-attempt webhook before its only POST", async () => {
    const webhook = "https://runtime.example/callback/fal?token=a+b/c=&task=task";
    const fetchImpl = vi.fn().mockResolvedValueOnce(json({ request_id: "accepted" }, 202));
    const webhookUrl = vi.fn(async (input) => {
      expect(input).toEqual({ task, attempt });
      expect(fetchImpl).not.toHaveBeenCalled();
      return webhook;
    });
    const adapter = create({ apiKey: "key", fetchImpl, webhookUrl });
    await expect(adapter.submit({ task, attempt })).resolves.toEqual({
      kind: "accepted",
      providerRequestId: "accepted",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const url = new URL(fetchImpl.mock.calls[0][0]);
    expect(url.pathname).toBe(`/${endpoint}`);
    expect(url.searchParams.get("fal_webhook")).toBe(webhook);
  });

  it("does not POST if the callback cannot be prepared", async () => {
    const fetchImpl = vi.fn();
    const adapter = create({
      apiKey: "key",
      fetchImpl,
      webhookUrl: async () => {
        throw new Error("callback unavailable");
      },
    });
    await expect(adapter.submit({ task, attempt })).rejects.toThrow("callback unavailable");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([408, 500, 503, 302])("keeps HTTP %i submission acceptance ambiguous", async (status) => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ detail: "private content policy error" }, status));
    await expect(create({ apiKey: "key", fetchImpl }).submit({ task, attempt })).resolves.toEqual({
      kind: "ambiguous",
      reason: status === 408 ? "timeout" : "transport_error",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("does not resubmit when the submit response is lost", async () => {
    const fetchImpl = vi.fn().mockRejectedValueOnce(new Error("private network error"));
    await expect(create({ apiKey: "key", fetchImpl }).submit({ task, attempt })).rejects.toThrow(
      "fal request transport failed",
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it.each([
    { error: "private inference error", error_type: "model_error" },
    { error_type: "validation_error" },
  ])("fails immediately for an authoritative completed error: %j", async (error) => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(json({ status: "COMPLETED", ...error }));
    await expect(create({ apiKey: "key", fetchImpl }).status({ task, attempt })).resolves.toEqual(
      failed,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("preserves completed content-policy mapping", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      json({
        status: "COMPLETED",
        error: "private explanation",
        error_type: "content_policy_violation",
      }),
    );
    await expect(create({ apiKey: "key", fetchImpl }).status({ task, attempt })).resolves.toEqual({
      kind: "failed",
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "errors.provider.contentPolicy",
    });
  });

  it("recovers malformed completion metadata without claiming failure", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(json({ status: "COMPLETED", error: {} }));
    await expect(create({ apiKey: "key", fetchImpl }).status({ task, attempt })).rejects.toThrow(
      "invalid completion error metadata",
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("terminates structured validation 422 after completion", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ status: "COMPLETED" }))
      .mockResolvedValueOnce(
        json(
          {
            detail: [
              { type: "value_error", loc: ["body", "image"], msg: "private validation details" },
            ],
          },
          422,
        ),
      );
    await expect(create({ apiKey: "key", fetchImpl }).status({ task, attempt })).resolves.toEqual(
      failed,
    );
  });

  it.each(["status", "result"])(
    "recovers a %s HTTP 503 even with policy-like intermediary text",
    async (operation) => {
      const fetchImpl = vi.fn();
      if (operation === "result") fetchImpl.mockResolvedValueOnce(json({ status: "COMPLETED" }));
      fetchImpl.mockResolvedValueOnce(json({ detail: "content policy intermediary error" }, 503));
      await expect(create({ apiKey: "key", fetchImpl }).status({ task, attempt })).rejects.toThrow(
        "HTTP 503",
      );
    },
  );
});
