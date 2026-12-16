import { expect, it, vi } from "vitest";
import { runWorkerLoop } from "./loop";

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
