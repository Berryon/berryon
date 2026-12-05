import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyBridgeCapability } from "./capability.js";
import type { ContainerMaterializeRequest } from "./contracts.js";

vi.mock("cloudflare:workers", () => ({
  WorkerEntrypoint: class {
    constructor(
      _ctx: unknown,
      public env: unknown,
    ) {}
  },
}));
vi.mock("@cloudflare/containers", () => ({ Container: class {}, ContainerProxy: class {} }));

const { MediaProcessorService } = await import("./index.js");
const SECRET = "offline-worker-bridge-secret";
const NOW = 1_000_000;
const request = {
  taskId: "task",
  attemptId: "attempt",
  outputs: [{ mediaType: "image", index: 0, sourceUrl: "https://cdn.example.com/image.png" }],
};

afterEach(() => vi.useRealTimers());

function service(
  fetchImpl: (request: Request) => Promise<Response>,
  head = vi.fn(async () => null),
) {
  return new MediaProcessorService(
    {} as ExecutionContext,
    {
      MEDIA_SOURCE_ALLOWLIST: "cdn.example.com",
      R2_BRIDGE_SECRET: SECRET,
      MEDIA_BUCKET: { head },
      MEDIA_PROCESSOR: { getByName: () => ({ fetch: fetchImpl }) },
    } as unknown as Env,
  );
}

describe("Worker materialization deadline", () => {
  it.each([undefined, NOW + 500_000, NOW + 25_000])(
    "clamps caller deadline %s and signs that expiry",
    async (requested) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(NOW);
      let internal: ContainerMaterializeRequest | undefined;
      const worker = service(async (request) => {
        internal = await request.json();
        return new Response("test stop", { status: 500 });
      });
      await expect(worker.materialize({ ...request, deadlineAt: requested })).rejects.toThrow(
        "test stop",
      );
      const deadlineAt = Math.min(requested ?? Infinity, NOW + 240_000);
      expect(internal?.deadlineAt).toBe(deadlineAt);
      const output = internal!.outputs[0]!;
      await expect(
        verifyBridgeCapability(SECRET, output.bridgeToken, output.r2Key, deadlineAt - 1),
      ).resolves.toBe(true);
      await expect(
        verifyBridgeCapability(SECRET, output.bridgeToken, output.r2Key, deadlineAt + 1),
      ).resolves.toBe(false);
    },
  );

  it("cancels a stalled container response body at the caller deadline", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(NOW);
    const cancelled = vi.fn();
    let consuming = false;
    let requestSignal: AbortSignal | undefined;
    const worker = service(async (request) => {
      requestSignal = request.signal;
      return new Response(
        new ReadableStream({
          pull() {
            consuming = true;
          },
          cancel: cancelled,
        }),
      );
    });
    const pending = worker.materialize({ ...request, deadlineAt: NOW + 100 });
    const rejected = expect(pending).rejects.toThrow("timed out");
    while (!consuming) await new Promise((resolve) => setImmediate(resolve));
    await vi.advanceTimersByTimeAsync(100);
    await rejected;
    expect(cancelled).toHaveBeenCalled();
    expect(requestSignal?.aborted).toBe(true);
  });

  it("does not start the container when initial R2 checks consume the budget", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(NOW);
    let finish: ((value: null) => void) | undefined;
    const head = vi.fn(
      () =>
        new Promise<null>((resolve) => {
          finish = resolve;
        }),
    );
    const fetchImpl = vi.fn(async () => new Response());
    const pending = service(fetchImpl, head).materialize({ ...request, deadlineAt: NOW + 100 });
    const rejected = expect(pending).rejects.toThrow("timed out");
    await vi.advanceTimersByTimeAsync(100);
    await rejected;
    finish!(null);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
