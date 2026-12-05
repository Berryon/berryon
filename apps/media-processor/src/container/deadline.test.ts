import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBridgeCapability } from "../capability.js";
import { CAPABILITY_HEADER, type ContainerMaterializeRequest } from "../contracts.js";
import { handleR2BridgeRequest } from "../r2-bridge.js";
import * as imageProcessing from "./image-processing.js";
import { materializeContainerRequest } from "./server.js";

const SECRET = "offline-materialization-secret";
const NOW = 1_000_000;
const png = await sharp({ create: { width: 1, height: 1, channels: 3, background: "red" } })
  .png()
  .toBuffer();

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function fixture(count = 1, duration = 240_000) {
  const deadlineAt = Date.now() + duration;
  const outputs = await Promise.all(
    Array.from({ length: count }, async (_, index) => {
      const r2Key = `generation-results/task/attempt/${index}`;
      return {
        index,
        r2Key,
        mediaType: "image" as const,
        imageFormat: "preserve" as const,
        sourceUrl: `https://cdn.example.com/${index}.png`,
        bridgeToken: await createBridgeCapability(SECRET, r2Key, deadlineAt),
      };
    }),
  );
  const request: ContainerMaterializeRequest = {
    taskId: "task",
    attemptId: "attempt",
    purpose: "result",
    deadlineAt,
    outputs,
    maxDownloadBytes: 1_000,
    maxOutputBytes: 1_000,
    downloadTimeoutMs: 30_000,
    probeTimeoutMs: 10_000,
    sourceHosts: ["cdn.example.com"],
  };
  const objects = new Map<string, R2Object>();
  const put = vi.fn(async (key: string, bytes: ArrayBuffer, options: R2PutOptions) => {
    if (objects.has(key)) return null;
    const object = {
      key,
      size: bytes.byteLength,
      etag: "etag",
      httpMetadata: options.httpMetadata,
      customMetadata: options.customMetadata,
    } as R2Object;
    objects.set(key, object);
    return object;
  });
  const env = {
    MEDIA_BUCKET: {
      put,
      head: async (key: string) => objects.get(key) ?? null,
    } as unknown as R2Bucket,
    R2_BRIDGE_SECRET: SECRET,
  };
  const source = vi.fn(
    async (_url: string, _init?: RequestInit) => new Response(Uint8Array.from(png)),
  );
  const fetchImpl = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.startsWith("https:")) return source(url, init);
    return handleR2BridgeRequest(new Request(url, init), env);
  });
  return { request, source, fetchImpl, put, env };
}

describe("materialization deadline", () => {
  it("materializes eight 25-second outputs with real signed capabilities and reuses them", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const f = await fixture(8);
    f.source.mockImplementation(async () => {
      vi.setSystemTime(Date.now() + 25_000);
      return new Response(Uint8Array.from(png));
    });
    const first = await materializeContainerRequest(f.request, f.fetchImpl);
    expect(first.artifacts.map((artifact) => artifact.r2Key)).toEqual(
      f.request.outputs.map((output) => output.r2Key),
    );
    expect(Date.now() - NOW).toBe(200_000);
    expect(f.put).toHaveBeenCalledTimes(8);
    await expect(materializeContainerRequest(f.request, f.fetchImpl)).resolves.toEqual(first);
    expect(f.source).toHaveBeenCalledTimes(8);
    expect(f.put).toHaveBeenCalledTimes(8);
  });

  it("shares the download budget across redirects", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const f = await fixture();
    f.source.mockImplementation(async () => {
      vi.setSystemTime(Date.now() + 20_000);
      return new Response(null, {
        status: 302,
        headers: { location: "https://cdn.example.com/next.png" },
      });
    });
    await expect(materializeContainerRequest(f.request, f.fetchImpl)).rejects.toThrow("timed out");
    expect(f.source).toHaveBeenCalledTimes(2);
    expect(f.put).not.toHaveBeenCalled();
  });

  it.each(["HEAD", "PUT"])(
    "aborts a stalled R2 %s at the whole-operation deadline",
    async (method) => {
      vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
      vi.setSystemTime(NOW);
      const f = await fixture(1, 100);
      let observedSignal: AbortSignal | undefined;
      const fetchImpl = async (input: string | URL | Request, init?: RequestInit) => {
        if (init?.method === method) {
          observedSignal = init.signal ?? undefined;
          return new Promise<Response>(() => {});
        }
        return f.fetchImpl(input, init);
      };
      // Keep this test independent of native libvips completion under fake timers.
      vi.spyOn(imageProcessing, "prepareImage").mockResolvedValue({
        data: png,
        info: { width: 1, height: 1, size: png.length },
        mimeType: "image/png",
      } as Awaited<ReturnType<typeof imageProcessing.prepareImage>>);
      const pending = materializeContainerRequest(f.request, fetchImpl);
      const rejected = expect(pending).rejects.toThrow("timed out");
      // Crypto-backed bridge calls complete on the real event loop.
      while (!observedSignal) await new Promise((resolve) => setImmediate(resolve));
      await vi.advanceTimersByTimeAsync(100);
      await rejected;
      expect(observedSignal.aborted).toBe(true);
      expect(f.put).not.toHaveBeenCalled();
    },
  );

  it("cancels a streaming source body at the operation deadline", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(NOW);
    const f = await fixture(1, 100);
    const cancelled = vi.fn();
    let consuming = false;
    f.source.mockImplementation(
      async () =>
        new Response(
          new ReadableStream<Uint8Array>({
            pull() {
              consuming = true;
            },
            cancel: cancelled,
          }),
        ),
    );
    const pending = materializeContainerRequest(f.request, f.fetchImpl);
    const rejected = expect(pending).rejects.toThrow("timed out");
    while (!consuming) await new Promise((resolve) => setImmediate(resolve));
    await vi.advanceTimersByTimeAsync(100);
    await rejected;
    expect(cancelled).toHaveBeenCalled();
    expect(f.put).not.toHaveBeenCalled();
  });

  it("does not publish processing that completes after the operation has timed out", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(NOW);
    const f = await fixture(2, 100);
    let finish: (() => void) | undefined;
    vi.spyOn(imageProcessing, "prepareImage").mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () =>
            resolve({
              data: png,
              info: { width: 1, height: 1, size: png.length },
              mimeType: "image/png",
            } as Awaited<ReturnType<typeof imageProcessing.prepareImage>>);
        }),
    );
    const pending = materializeContainerRequest(f.request, f.fetchImpl);
    const rejected = expect(pending).rejects.toThrow("timed out");
    while (!finish) await new Promise((resolve) => setImmediate(resolve));
    await vi.advanceTimersByTimeAsync(100);
    await rejected;
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(f.put).not.toHaveBeenCalled();
    expect(f.source).toHaveBeenCalledTimes(1);
  });

  it("resumes only missing artifacts after expiry without rewriting the first result", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const f = await fixture(2, 100);
    f.source.mockImplementation(async () => {
      vi.setSystemTime(Date.now() + 60);
      return new Response(Uint8Array.from(png));
    });
    await expect(materializeContainerRequest(f.request, f.fetchImpl)).rejects.toThrow("timed out");
    expect(f.put).toHaveBeenCalledTimes(1);
    f.request.deadlineAt = Date.now() + 100;
    for (const output of f.request.outputs)
      output.bridgeToken = await createBridgeCapability(SECRET, output.r2Key, f.request.deadlineAt);
    await expect(materializeContainerRequest(f.request, f.fetchImpl)).resolves.toMatchObject({
      artifacts: [{}, {}],
    });
    expect(f.source).toHaveBeenCalledTimes(3);
    expect(f.put).toHaveBeenCalledTimes(2);
  });

  it("honors legacy token expiry when the Worker omits deadlineAt", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(NOW);
    const f = await fixture(1, 60_000);
    delete f.request.deadlineAt;
    const pending = materializeContainerRequest(f.request, () => new Promise(() => {}));
    const rejected = expect(pending).rejects.toThrow("timed out");
    await vi.advanceTimersByTimeAsync(60_000);
    await rejected;
  });

  it("does not write when the second HMAC verification crosses the token expiry", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const f = await fixture(1, 100);
    const verify = crypto.subtle.verify.bind(crypto.subtle);
    let verifications = 0;
    vi.spyOn(crypto.subtle, "verify").mockImplementation(async (...args) => {
      const valid = await verify(...args);
      verifications += 1;
      if (verifications === 2) vi.setSystemTime(NOW + 100);
      return valid;
    });
    const output = f.request.outputs[0]!;
    const result = await handleR2BridgeRequest(
      new Request(`http://media.r2/${output.r2Key}`, {
        method: "PUT",
        body: Uint8Array.from(png),
        headers: {
          [CAPABILITY_HEADER]: output.bridgeToken,
          "content-type": "image/png",
          "x-media-meta-media-type": "image",
          "x-media-meta-width": "1",
          "x-media-meta-height": "1",
        },
      }),
      f.env,
    );
    expect(verifications).toBe(2);
    expect(result.status).toBe(403);
    expect(f.put).not.toHaveBeenCalled();
  });

  it("cancels a slow signed PUT body at expiry before any bucket write", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(NOW);
    const f = await fixture(1, 100);
    const cancelled = vi.fn();
    let started = false;
    const body = new ReadableStream<Uint8Array>({
      pull() {
        started = true;
      },
      cancel: cancelled,
    });
    const output = f.request.outputs[0]!;
    const pending = handleR2BridgeRequest(
      new Request(`http://media.r2/${output.r2Key}`, {
        method: "PUT",
        duplex: "half",
        body,
        headers: {
          [CAPABILITY_HEADER]: output.bridgeToken,
          "content-type": "image/png",
          "x-media-meta-media-type": "image",
          "x-media-meta-width": "1",
          "x-media-meta-height": "1",
        },
      } as RequestInit),
      f.env,
    );
    // Wait for HMAC verification and body consumption to be active.
    while (!started || vi.getTimerCount() === 0)
      await new Promise((resolve) => setImmediate(resolve));
    await vi.advanceTimersByTimeAsync(100);
    expect((await pending).status).toBe(504);
    expect(cancelled).toHaveBeenCalled();
    expect(f.put).not.toHaveBeenCalled();
  });
});
