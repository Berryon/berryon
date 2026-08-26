import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { runWorkerLoop } from "./loop";

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
}

describe("worker loop", () => {
  it("honors global concurrency before claiming more work", async () => {
    const firstTask = { id: randomUUID(), status: "running" as const };
    const secondTask = { id: randomUUID(), status: "running" as const };
    const thirdTask = { id: randomUUID(), status: "running" as const };
    const claimNextQueuedTask = vi
      .fn()
      .mockResolvedValueOnce(firstTask)
      .mockResolvedValueOnce(secondTask)
      .mockResolvedValueOnce(thirdTask)
      .mockResolvedValue(null);

    const thirdTaskGate = createDeferred<void>();
    const firstTaskGate = createDeferred<void>();
    const secondTaskGate = createDeferred<void>();
    const executeTask = vi
      .fn()
      .mockImplementationOnce(async () => firstTaskGate.promise)
      .mockImplementationOnce(async () => secondTaskGate.promise)
      .mockImplementationOnce(async () => {
        thirdTaskGate.resolve();
      });

    const controller = new AbortController();
    const loopPromise = runWorkerLoop({
      repository: { claimNextQueuedTask },
      executeTask,
      concurrency: 2,
      pollIntervalMs: 10,
      staleAfterMs: 60_000,
      sleep: vi.fn().mockResolvedValue(undefined),
      signal: controller.signal,
    });

    await vi.waitFor(() => {
      expect(executeTask).toHaveBeenCalledTimes(2);
    });
    expect(claimNextQueuedTask).toHaveBeenCalledTimes(2);

    firstTaskGate.resolve();
    await thirdTaskGate.promise;

    expect(executeTask).toHaveBeenCalledTimes(3);
    expect(claimNextQueuedTask).toHaveBeenCalledTimes(3);

    controller.abort();
    secondTaskGate.resolve();
    await loopPromise;
  });

  it("sleeps when there is no claimable work", async () => {
    const claimNextQueuedTask = vi.fn().mockResolvedValue(null);
    const controller = new AbortController();
    const sleep = vi.fn().mockImplementation(async () => {
      controller.abort();
    });

    const loopPromise = runWorkerLoop({
      repository: { claimNextQueuedTask },
      executeTask: vi.fn(),
      concurrency: 1,
      pollIntervalMs: 250,
      staleAfterMs: 60_000,
      sleep,
      signal: controller.signal,
    });

    await loopPromise;
    expect(sleep).toHaveBeenCalledWith(250, controller.signal);
  });

  it("polls for new work while an older task is still running and capacity is available", async () => {
    const firstTask = { id: randomUUID(), status: "running" as const };
    const secondTask = { id: randomUUID(), status: "running" as const };
    let taskAvailable = false;
    const claimNextQueuedTask = vi
      .fn()
      .mockResolvedValueOnce(firstTask)
      .mockImplementation(async () => (taskAvailable ? secondTask : null));
    const firstTaskGate = createDeferred<void>();
    const secondTaskGate = createDeferred<void>();
    const executeTask = vi
      .fn()
      .mockImplementationOnce(async () => firstTaskGate.promise)
      .mockImplementationOnce(async () => secondTaskGate.promise);
    const controller = new AbortController();
    const sleep = vi.fn().mockImplementation(async () => {
      taskAvailable = true;
    });

    const loopPromise = runWorkerLoop({
      repository: { claimNextQueuedTask },
      executeTask,
      concurrency: 2,
      pollIntervalMs: 250,
      staleAfterMs: 60_000,
      sleep,
      signal: controller.signal,
    });

    await vi.waitFor(() => expect(executeTask).toHaveBeenCalledTimes(2));
    expect(sleep).toHaveBeenCalledWith(250, controller.signal);

    controller.abort();
    firstTaskGate.resolve();
    secondTaskGate.resolve();
    await loopPromise;
  });

  it("waits for in-flight work to finish after shutdown is requested", async () => {
    const task = { id: randomUUID(), status: "running" as const };
    const claimNextQueuedTask = vi.fn().mockResolvedValueOnce(task);
    const taskGate = createDeferred<void>();
    const executeTask = vi.fn().mockImplementation(async () => taskGate.promise);
    const controller = new AbortController();

    const loopPromise = runWorkerLoop({
      repository: { claimNextQueuedTask },
      executeTask,
      concurrency: 1,
      pollIntervalMs: 250,
      staleAfterMs: 60_000,
      sleep: vi.fn().mockResolvedValue(undefined),
      signal: controller.signal,
    });

    await vi.waitFor(() => {
      expect(executeTask).toHaveBeenCalledTimes(1);
    });

    controller.abort();

    let settled = false;
    void loopPromise.then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled).toBe(false);

    taskGate.resolve();
    await loopPromise;
    expect(settled).toBe(true);
  });
});
