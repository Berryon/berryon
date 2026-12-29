import { expect, it, vi } from "vitest";
import { DesktopWorkerControl, runWorkerLoop } from "./loop";

it.each(["55P03", "40P01", "40001"])(
  "backs off after a rolled back claim (%s) and resumes polling",
  async (code) => {
    const controller = new AbortController();
    const cause = Object.assign(new Error("busy"), { code });
    const claim = vi
      .fn()
      .mockRejectedValueOnce(new Error("query failed", { cause }))
      .mockImplementationOnce(async () => {
        controller.abort();
        return null;
      });
    const sleep = vi.fn(async () => {});
    const logger = { error: vi.fn() };
    await runWorkerLoop({
      repository: { claimNextQueuedTask: claim },
      executeTask: vi.fn(),
      concurrency: 2,
      pollIntervalMs: 400,
      staleAfterMs: 60000,
      signal: controller.signal,
      sleep,
      logger,
    });
    expect(sleep).toHaveBeenCalledExactlyOnceWith(400, controller.signal);
    expect(claim).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenCalledOnce();
  },
);

it("surfaces non-transient claim errors", async () => {
  const claim = vi.fn().mockRejectedValue(new Error("bad query"));
  await expect(
    runWorkerLoop({
      repository: { claimNextQueuedTask: claim },
      executeTask: vi.fn(),
      concurrency: 1,
      pollIntervalMs: 400,
      staleAfterMs: 60000,
    }),
  ).rejects.toThrow("bad query");
});

it("keeps desktop work in the same loop across claim failures", async () => {
  const stop = new AbortController();
  const desktop = new DesktopWorkerControl();
  const executeTask = vi.fn(
    async () =>
      new Promise<void>((resolve) => stop.signal.addEventListener("abort", () => resolve())),
  );
  const claim = vi
    .fn()
    .mockResolvedValueOnce({ id: "active" })
    .mockRejectedValueOnce(new Error("bad query"))
    .mockImplementationOnce(async () => {
      expect(desktop.active.has("active")).toBe(true);
      stop.abort();
      return null;
    });
  const sleep = vi.fn(async () => {});
  await runWorkerLoop({
    desktop,
    repository: { claimNextQueuedTask: claim },
    executeTask,
    concurrency: 2,
    pollIntervalMs: 50,
    staleAfterMs: 60000,
    signal: stop.signal,
    sleep,
    logger: { error: vi.fn() },
  });
  expect(executeTask).toHaveBeenCalledOnce();
  expect(claim).toHaveBeenCalledTimes(3);
  expect(sleep.mock.calls).toEqual([[1000, expect.any(AbortSignal)]]);
});
