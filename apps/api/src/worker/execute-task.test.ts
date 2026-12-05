import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { executeTask } from "./execute-task";

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
}

describe("execute-task", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends heartbeats while delegated execution is still running", async () => {
    vi.useFakeTimers();

    const taskId = randomUUID();
    const updateHeartbeat = vi.fn().mockResolvedValue(undefined);
    const deferred = createDeferred<{ status: "deferred" }>();

    const execution = executeTask(
      {
        id: taskId,
        projectId: randomUUID(),
        userId: "user-1",
        status: "running",
        type: "image_generate",
        provider: "fal",
        providerModel: "nano-banana-2",
        providerTaskId: null,
        creditsReserved: 50,
        requestPayload: { prompt: "heartbeat" },
        attemptCount: 1,
      },
      {
        repository: {
          updateHeartbeat,
          requeueTask: vi.fn(),
        },
        heartbeatIntervalMs: 1_000,
        runTask: vi.fn().mockReturnValue(deferred.promise),
      },
    );

    await vi.advanceTimersByTimeAsync(3_000);

    expect(updateHeartbeat).toHaveBeenCalledTimes(3);
    expect(updateHeartbeat).toHaveBeenNthCalledWith(
      1,
      {
        id: taskId,
        attemptCount: 1,
      },
      expect.any(Object),
    );

    deferred.resolve({ status: "deferred" });
    await execution;

    await vi.advanceTimersByTimeAsync(3_000);
    expect(updateHeartbeat).toHaveBeenCalledTimes(3);
  });

  it("requeues the task when the delegated runner reports a retryable provider failure", async () => {
    const taskId = randomUUID();
    const requeueTask = vi.fn().mockResolvedValue(undefined);

    await executeTask(
      {
        id: taskId,
        projectId: randomUUID(),
        userId: "user-1",
        status: "running",
        type: "image_generate",
        provider: "fal",
        providerModel: "nano-banana-2",
        providerTaskId: null,
        creditsReserved: 50,
        requestPayload: { prompt: "runner exploded" },
        attemptCount: 1,
      },
      {
        repository: {
          updateHeartbeat: vi.fn(),
          requeueTask,
        },
        heartbeatIntervalMs: 60_000,
        runTask: vi.fn().mockResolvedValue({
          status: "retryable",
          errorCode: "PROVIDER_RETRYABLE",
          errorMessage: "provider busy",
          retryAfterMs: 30_000,
        }),
      },
    );

    expect(requeueTask).toHaveBeenCalledWith(
      {
        id: taskId,
        attemptCount: 1,
      },
      expect.objectContaining({
        errorCode: "PROVIDER_RETRYABLE",
        errorMessage: "provider busy",
        retryAfterMs: 30_000,
      }),
    );
  });

  it("lets unexpected runner errors bubble so the stale-task reclaim path can recover them", async () => {
    const requeueTask = vi.fn();

    await expect(
      executeTask(
        {
          id: randomUUID(),
          projectId: randomUUID(),
          userId: "user-1",
          status: "running",
          type: "image_generate",
          provider: "fal",
          providerModel: "nano-banana-2",
          providerTaskId: null,
          creditsReserved: 50,
          requestPayload: { prompt: "hello" },
          attemptCount: 2,
        },
        {
          repository: {
            updateHeartbeat: vi.fn(),
            requeueTask,
          },
          heartbeatIntervalMs: 60_000,
          runTask: vi.fn().mockRejectedValue(new Error("write exploded")),
        },
      ),
    ).rejects.toThrow("write exploded");

    expect(requeueTask).not.toHaveBeenCalled();
  });

  it("passes the full claimed task payload through to the delegated runner", async () => {
    const runTask = vi.fn().mockResolvedValue({ status: "deferred" });
    const task = {
      id: randomUUID(),
      projectId: randomUUID(),
      userId: "user-1",
      status: "running" as const,
      type: "video_generate" as const,
      provider: "apimart",
      providerModel: "veo-3.1-fast-generate-preview",
      providerTaskId: "provider-123",
      creditsReserved: 200,
      requestPayload: { prompt: "ship it", duration: 8 },
      attemptCount: 3,
    };

    await executeTask(task, {
      repository: {
        updateHeartbeat: vi.fn(),
        requeueTask: vi.fn(),
      },
      heartbeatIntervalMs: 60_000,
      runTask,
    });

    expect(runTask).toHaveBeenCalledWith(task, undefined);
  });

  it("logs task lifecycle details for local worker observability", async () => {
    const logger = {
      error: vi.fn(),
      log: vi.fn(),
    };
    const task = {
      id: randomUUID(),
      projectId: randomUUID(),
      userId: "user-1",
      status: "running" as const,
      type: "image_generate" as const,
      provider: "apimart",
      providerModel: "nano-banana-2",
      providerTaskId: null,
      creditsReserved: 8,
      requestPayload: { prompt: "visible logs", model: "nano-banana-2" },
      attemptCount: 1,
    };

    await executeTask(task, {
      repository: {
        updateHeartbeat: vi.fn(),
        requeueTask: vi.fn(),
      },
      heartbeatIntervalMs: 60_000,
      runTask: vi.fn().mockResolvedValue({ status: "succeeded" }),
      logger,
    });

    expect(logger.log).toHaveBeenCalledWith(
      "[Worker] Executing task",
      expect.objectContaining({
        taskId: task.id,
        type: "image_generate",
        provider: "apimart",
        providerModel: "nano-banana-2",
        attemptCount: 1,
      }),
    );
    expect(logger.log).toHaveBeenCalledWith(
      "[Worker] Succeeded task",
      expect.objectContaining({
        taskId: task.id,
        provider: "apimart",
        providerModel: "nano-banana-2",
      }),
    );
  });

  it("logs a finalized business failure as failed rather than completed", async () => {
    const logger = { error: vi.fn(), log: vi.fn() };
    const task = {
      id: randomUUID(),
      projectId: randomUUID(),
      userId: "user-1",
      status: "running" as const,
      type: "image_generate" as const,
      provider: "fal",
      providerModel: "nano-banana-2",
      providerTaskId: null,
      creditsReserved: 8,
      requestPayload: { prompt: "fail truthfully" },
      attemptCount: 3,
    };

    await executeTask(task, {
      repository: { updateHeartbeat: vi.fn(), requeueTask: vi.fn() },
      heartbeatIntervalMs: 60_000,
      runTask: vi.fn().mockResolvedValue({
        status: "failed",
        errorCode: "PROVIDER_EXECUTION_FAILED",
        errorMessage: "content rejected",
      }),
      logger,
    });

    expect(logger.log).not.toHaveBeenCalledWith("[Worker] Succeeded task", expect.anything());
    expect(logger.error).toHaveBeenCalledWith(
      "[Worker] Failed task",
      expect.objectContaining({
        taskId: task.id,
        errorCode: "PROVIDER_EXECUTION_FAILED",
        errorMessage: "content rejected",
      }),
    );
  });
});
