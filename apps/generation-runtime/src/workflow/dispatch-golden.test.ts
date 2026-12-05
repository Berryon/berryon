import { describe, expect, it, vi } from "vitest";
import { createApimartWebhookUrl } from "../callbacks/apimart";
import { createFalWebhookUrl } from "../callbacks/fal";
import type { GenerationWorkflowBindingLike } from "../dispatch/dispatch";
import { dispatchGenerationWorkflow } from "../dispatch/dispatch";
import { handleRequest } from "../http";
import type { PreparedAttempt, WorkflowTaskRecord } from "./contracts";

const TASK_ID = "00000000-0000-4000-8000-000000000201";
const SERVICE_TOKEN = "service-secret-with-at-least-32-bytes";

const nodeSubtle = globalThis.crypto.subtle as unknown as {
  timingSafeEqual?: (first: ArrayBuffer, second: ArrayBuffer) => boolean;
};
if (!nodeSubtle.timingSafeEqual) {
  Object.defineProperty(nodeSubtle, "timingSafeEqual", {
    value: (first: ArrayBuffer, second: ArrayBuffer) => {
      const left = new Uint8Array(first);
      const right = new Uint8Array(second);
      if (left.length !== right.length) return false;
      let difference = 0;
      for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
      return difference === 0;
    },
  });
}

function workflowInstance(status: Record<string, unknown> = { phase: "queued" }) {
  return { id: TASK_ID, status: vi.fn().mockResolvedValue(status) };
}

describe("Workflow dispatch golden cases", () => {
  it("protects the media canary with dedicated auth and propagates a failed probe", async () => {
    const workflow = { create: vi.fn(), get: vi.fn() };
    const run = vi
      .fn()
      .mockResolvedValue({ ok: false, hosts: [{ host: "img.berryon.ai", ok: false }] });
    const canaryToken = "canary-secret-with-at-least-32-bytes";
    const post = (route: string, token: string, configuredToken?: string) =>
      handleRequest(
        new Request(`https://runtime.example/internal/${route}`, {
          method: "POST",
          headers: { authorization: `Bearer ${token}` },
        }),
        { GENERATION_RUNTIME_SERVICE_TOKEN: SERVICE_TOKEN, MEDIA_CANARY_TOKEN: configuredToken },
        workflow,
        undefined,
        undefined,
        undefined,
        run,
      );
    const route = "media-input-canary";
    expect((await post(route, "wrong", canaryToken)).status).toBe(401);
    expect((await post(route, SERVICE_TOKEN, canaryToken)).status).toBe(401);
    expect((await post(route, canaryToken)).status).toBe(401);
    for (const dispatch of ["dispatch", "payment-dispatch"]) {
      expect((await post(dispatch, canaryToken, canaryToken)).status).toBe(401);
    }
    expect(run).not.toHaveBeenCalled();
    expect((await post(route, canaryToken, canaryToken)).status).toBe(503);
    expect(run).toHaveBeenCalledOnce();
    run.mockResolvedValueOnce({ ok: true, hosts: [] });
    expect((await post(route, canaryToken, canaryToken)).status).toBe(200);
    expect(workflow.create).not.toHaveBeenCalled();
  });

  it("routes FAL callbacks separately and rejects missing signatures before recording", async () => {
    const callbackUrl = await createFalWebhookUrl("https://runtime.example", SERVICE_TOKEN, {
      task: { taskId: TASK_ID, provider: "fal" } as WorkflowTaskRecord,
      attempt: { attemptId: "00000000-0000-4000-8000-000000000202" } as PreparedAttempt,
    });
    const binding = { create: vi.fn(), get: vi.fn() };
    const apimartReceipt = vi.fn();
    const falReceipt = vi.fn();
    const response = await handleRequest(
      new Request(callbackUrl, {
        method: "POST",
        body: JSON.stringify({ request_id: "fal-request", status: "OK" }),
      }),
      { GENERATION_RUNTIME_SERVICE_TOKEN: SERVICE_TOKEN },
      binding,
      undefined,
      apimartReceipt,
      falReceipt,
    );
    expect(response.status).toBe(401);
    expect(apimartReceipt).not.toHaveBeenCalled();
    expect(falReceipt).not.toHaveBeenCalled();
    expect(binding.create).not.toHaveBeenCalled();
  });

  it("routes provider callbacks through URL authentication and durable receipts, not internal dispatch", async () => {
    const callbackUrl = await createApimartWebhookUrl("https://runtime.example", SERVICE_TOKEN, {
      task: { taskId: TASK_ID, provider: "apimart" } as WorkflowTaskRecord,
      attempt: { attemptId: "00000000-0000-4000-8000-000000000202" } as PreparedAttempt,
    });
    const binding = { create: vi.fn(), get: vi.fn() };
    const recordReceipt = vi.fn().mockResolvedValue("accepted");
    const response = await handleRequest(
      new Request(`${callbackUrl}/callback`, {
        method: "POST",
        body: JSON.stringify({ id: "task_provider", status: "completed" }),
      }),
      { GENERATION_RUNTIME_SERVICE_TOKEN: SERVICE_TOKEN },
      binding,
      undefined,
      recordReceipt,
    );
    expect(response.status).toBe(202);
    expect(recordReceipt).toHaveBeenCalledWith({
      taskId: TASK_ID,
      attemptId: "00000000-0000-4000-8000-000000000202",
      providerRequestId: "task_provider",
    });
    expect(binding.create).not.toHaveBeenCalled();
  });
  it("treats create failure followed by get/status success as a duplicate", async () => {
    const createError = new Error("workflow already exists");
    const existing = workflowInstance({ phase: "running" });
    const binding: GenerationWorkflowBindingLike = {
      create: vi.fn().mockRejectedValue(createError),
      get: vi.fn().mockResolvedValue(existing),
    };

    await expect(dispatchGenerationWorkflow(binding, TASK_ID)).resolves.toEqual({
      kind: "duplicate",
      workflowInstanceId: TASK_ID,
      existingStatus: { phase: "running" },
    });
    expect(binding.create).toHaveBeenCalledTimes(1);
    expect(binding.get).toHaveBeenCalledWith(TASK_ID);
    expect(existing.status).toHaveBeenCalledTimes(1);
  });

  it.each([
    { label: "get fails", get: vi.fn().mockRejectedValue(new Error("get failed")) },
    {
      label: "status fails",
      get: vi.fn().mockResolvedValue({
        id: TASK_ID,
        status: vi.fn().mockRejectedValue(new Error("status failed")),
      }),
    },
  ])("rethrows the original create error when $label", async ({ get }) => {
    const createError = new Error("original create error");
    const binding: GenerationWorkflowBindingLike = {
      create: vi.fn().mockRejectedValue(createError),
      get,
    };

    await expect(dispatchGenerationWorkflow(binding, TASK_ID)).rejects.toBe(createError);
  });

  it("accepts a valid bearer token and dispatches the authenticated request", async () => {
    const existing = workflowInstance();
    const binding: GenerationWorkflowBindingLike = {
      create: vi.fn().mockResolvedValue(existing),
      get: vi.fn(),
    };
    const request = new Request("https://runtime.example/internal/dispatch", {
      method: "POST",
      headers: {
        authorization: `Bearer ${SERVICE_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ taskId: TASK_ID, workflowInstanceId: TASK_ID }),
    });

    const response = await handleRequest(
      request,
      { GENERATION_RUNTIME_SERVICE_TOKEN: SERVICE_TOKEN },
      binding,
    );

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toMatchObject({
      kind: "created",
      workflowInstanceId: TASK_ID,
    });
    expect(binding.create).toHaveBeenCalledTimes(1);
  });

  it.each([null, `Basic ${SERVICE_TOKEN}`, "Bearer wrong-secret"])(
    "rejects an invalid bearer token: %s",
    async (authorization) => {
      const binding: GenerationWorkflowBindingLike = {
        create: vi.fn(),
        get: vi.fn(),
      };
      const request = new Request("https://runtime.example/internal/dispatch", {
        method: "POST",
        headers: {
          ...(authorization ? { authorization } : {}),
          "content-type": "application/json",
        },
        body: JSON.stringify({ taskId: TASK_ID, workflowInstanceId: TASK_ID }),
      });

      const response = await handleRequest(
        request,
        { GENERATION_RUNTIME_SERVICE_TOKEN: SERVICE_TOKEN },
        binding,
      );

      expect(response.status).toBe(401);
      expect(binding.create).not.toHaveBeenCalled();
    },
  );
});
