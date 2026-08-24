import { describe, expect, it, vi } from "vitest";
import {
  type GenerationRuntimeDispatchOptions,
  dispatchGenerationTask,
} from "./generation-runtime-dispatch";

type DispatchableTask = Parameters<typeof dispatchGenerationTask>[0];

const runtimeConfig = {
  GENERATION_RUNTIME_URL: "https://generation-runtime.example",
  GENERATION_RUNTIME_SERVICE_TOKEN: "runtime-secret-that-must-not-be-logged",
} satisfies NonNullable<GenerationRuntimeDispatchOptions["config"]>;

function workflowTask(overrides: Partial<DispatchableTask> = {}): DispatchableTask {
  return {
    id: "task-123",
    workflowInstanceId: "workflow-123",
    executionEngine: "cloudflare_workflow",
    status: "queued",
    executionPhase: "dispatching",
    ...overrides,
  };
}

describe("generation runtime dispatch", () => {
  it("skips legacy tasks without logging or calling the runtime", async () => {
    const fetchImpl = vi.fn();
    const warn = vi.fn();

    const result = await dispatchGenerationTask(
      workflowTask({
        executionEngine: "legacy_worker",
        workflowInstanceId: null,
        executionPhase: null,
      }),
      { config: runtimeConfig, fetchImpl, warn },
    );

    expect(result).toEqual({ attempted: false, reason: "engine_not_workflow" });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("only dispatches queued tasks in the dispatching phase", async () => {
    const fetchImpl = vi.fn();
    const warn = vi.fn();

    const result = await dispatchGenerationTask(workflowTask({ executionPhase: "waiting_lane" }), {
      config: runtimeConfig,
      fetchImpl,
      warn,
    });

    expect(result).toEqual({
      attempted: false,
      reason: "task_not_queued_for_dispatch",
    });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "generation_runtime_dispatch_warning",
        reason: "task_not_queued_for_dispatch",
      }),
      "generation runtime dispatch deferred",
    );
  });

  it("posts the stable task and workflow identity with the service token", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    const info = vi.fn();
    const warn = vi.fn();

    const result = await dispatchGenerationTask(workflowTask(), {
      config: runtimeConfig,
      fetchImpl,
      info,
      timeoutMs: 50,
      warn,
    });

    expect(result).toEqual({ attempted: true, dispatched: true, httpStatus: 202 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, request] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("https://generation-runtime.example/internal/dispatch");
    expect(request).toMatchObject({
      method: "POST",
      headers: {
        authorization: `Bearer ${runtimeConfig.GENERATION_RUNTIME_SERVICE_TOKEN}`,
        "content-type": "application/json",
      },
    });
    expect(JSON.parse(request.body as string)).toEqual({
      taskId: "task-123",
      workflowInstanceId: "workflow-123",
    });
    expect(request.signal).toBeInstanceOf(AbortSignal);
    expect(info).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "generation_runtime_dispatch_result",
        outcome: "dispatched",
        httpStatus: 202,
        durationMs: expect.any(Number),
      }),
      "generation runtime dispatch completed",
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it("turns missing configuration into a bounded warning without exposing the token", async () => {
    const warn = vi.fn();
    const secret = runtimeConfig.GENERATION_RUNTIME_SERVICE_TOKEN;

    const result = await dispatchGenerationTask(workflowTask(), {
      config: {
        GENERATION_RUNTIME_URL: undefined,
        GENERATION_RUNTIME_SERVICE_TOKEN: secret,
      },
      warn,
    });

    expect(result).toEqual({ attempted: false, reason: "missing_configuration" });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(secret);
    expect(JSON.stringify(warn.mock.calls)).toContain("missing_configuration");
  });

  it("turns a runtime 500 into a warning and never logs the response body", async () => {
    const secret = runtimeConfig.GENERATION_RUNTIME_SERVICE_TOKEN;
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ error: secret }), { status: 500 }));
    const warn = vi.fn();

    const result = await dispatchGenerationTask(workflowTask(), {
      config: runtimeConfig,
      fetchImpl,
      warn,
    });

    expect(result).toEqual({
      attempted: true,
      dispatched: false,
      reason: "http_error",
      httpStatus: 500,
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(secret);
  });

  it("turns an AbortSignal timeout into a warning without propagating the error", async () => {
    const secret = runtimeConfig.GENERATION_RUNTIME_SERVICE_TOKEN;
    const fetchImpl = vi.fn(
      (_input: Parameters<typeof fetch>[0], init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => reject(new DOMException(secret, "TimeoutError")),
            { once: true },
          );
        }),
    );
    const warn = vi.fn();

    const result = await dispatchGenerationTask(workflowTask(), {
      config: runtimeConfig,
      fetchImpl,
      timeoutMs: 5,
      warn,
    });

    expect(result).toEqual({ attempted: true, dispatched: false, reason: "timeout" });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(secret);
  });
});
