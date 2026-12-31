import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { klingLongImageReferenceIssue } from "@repo/shared";
import { ApiError } from "@/lib/api";
import {
  createStudioUploadScheduler,
  detectStudioImageMimeType,
  formatClipDurationBadge,
  isAbortUploadError,
  isMarketingUploadUrl,
  isRetryableStudioUploadError,
  uploadStudioImageQuiet,
} from "./studio-upload-helper";

describe("studio-upload-helper", () => {
  it("uploads through the relay URL from presign first and falls back to storage", async () => {
    const puts: string[] = [];
    const fetchMock = mock.method(
      globalThis,
      "fetch",
      async (input: string, init?: RequestInit) => {
        const url = String(input);
        if (init?.method === "PUT") {
          puts.push(url);
          if (url.includes("relay")) throw new TypeError("Failed to fetch");
          return new Response(null, { status: 200 });
        }
        const data = url.endsWith("/confirm")
          ? { cdnUrl: "https://img.example/image" }
          : {
              uploadUrl: "https://r2.example/upload",
              relayUrl: "https://relay.example/upload",
              key: "image",
            };
        return Response.json({ success: true, data });
      },
    );
    try {
      const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const url = await uploadStudioImageQuiet(new File([bytes], "image.png"));
      assert.equal(url, "https://img.example/image");
      assert.deepEqual(puts, ["https://relay.example/upload", "https://r2.example/upload"]);
    } finally {
      fetchMock.mock.restore();
    }
  });

  it("detects marketing-tools upload URLs vs generation result URLs and enforces owner scope", () => {
    assert.equal(
      isMarketingUploadUrl("https://img.berryon.ai/users/u1/marketing-tools/uploads/abc.png"),
      true,
    );
    assert.equal(
      isMarketingUploadUrl("https://img.berryon.ai/users/u1/marketing-tools/uploads/abc.png", "u1"),
      true,
    );
    assert.equal(
      isMarketingUploadUrl("https://img.berryon.ai/users/u2/marketing-tools/uploads/abc.png", "u1"),
      false,
    );
    assert.equal(
      isMarketingUploadUrl("http://img.berryon.ai/users/u1/marketing-tools/uploads/abc.png", "u1"),
      false,
    );
    assert.equal(
      isMarketingUploadUrl("https://evil.example/users/u1/marketing-tools/uploads/abc.png", "u1"),
      false,
    );
    assert.equal(
      isMarketingUploadUrl("https://img.berryon.ai/generation-results/u1/out.webp"),
      false,
    );
  });

  it("formats fractional clip duration badges concisely without altering exact values", () => {
    assert.equal(formatClipDurationBadge(0), "0s");
    assert.equal(formatClipDurationBadge(Number.NaN), "0s");
    assert.equal(formatClipDurationBadge(6), "6s");
    assert.equal(formatClipDurationBadge(6.25), "6.3s");
    assert.equal(formatClipDurationBadge(12.5), "12.5s");
    assert.equal(formatClipDurationBadge(30.0), "30s");
  });

  it("detects actual magic-byte MIME types instead of trusting file.type", async () => {
    const webpHeader = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    const disguisedPng = new File([webpHeader], "fake.png", { type: "image/png" });
    const emptyMimeWebp = new File([webpHeader], "no-type.png", { type: "" });
    const detectedFake = await detectStudioImageMimeType(disguisedPng);
    const detectedEmpty = await detectStudioImageMimeType(emptyMimeWebp);
    assert.equal(detectedFake, "image/webp");
    assert.equal(detectedEmpty, "image/webp");
    assert.equal(
      klingLongImageReferenceIssue({
        width: 560,
        height: 560,
        fileSize: 1024,
        mimeType: detectedFake ?? undefined,
      })?.code,
      "KLING_LONG_IMAGE_REF_TYPE",
    );
    assert.equal(
      klingLongImageReferenceIssue({
        width: 560,
        height: 560,
        fileSize: 1024,
        mimeType: detectedEmpty ?? undefined,
      })?.code,
      "KLING_LONG_IMAGE_REF_TYPE",
    );

    const pngHeader = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    assert.equal(
      await detectStudioImageMimeType(new File([pngHeader], "image.bin", { type: "" })),
      "image/png",
    );

    const jpegHeader = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    assert.equal(
      await detectStudioImageMimeType(new File([jpegHeader], "image.bin", { type: "" })),
      "image/jpeg",
    );

    assert.equal(
      await detectStudioImageMimeType(
        new File([new TextEncoder().encode("hello world!")], "notes.png", { type: "image/png" }),
      ),
      null,
    );
  });

  it("throttles 20-file bursts below Cloud's 5/sec and 40/min sliding-window limits with max concurrency 3", async () => {
    let clock = 10_000;
    const scheduler = createStudioUploadScheduler({
      now: () => clock,
      sleep: async (ms, signal) => {
        if (signal?.aborted)
          throw Object.assign(new Error("Upload aborted"), { name: "AbortError" });
        clock += ms;
      },
    });
    const serverPresigns: number[] = [];
    let active = 0;
    let peakActive = 0;

    const results = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        scheduler.run(async ({ acquirePresignSlot }) => {
          active += 1;
          peakActive = Math.max(peakActive, active);
          try {
            await acquirePresignSlot();
            const inSecond = serverPresigns.filter((ts) => ts > clock - 1000).length;
            const inMinute = serverPresigns.filter((ts) => ts > clock - 60_000).length;
            assert.ok(inSecond < 5, `Exceeded 5/sec at ${clock}`);
            assert.ok(inMinute < 40, `Exceeded 40/min at ${clock}`);
            serverPresigns.push(clock);
            return index;
          } finally {
            active -= 1;
          }
        }),
      ),
    );

    assert.equal(results.length, 20);
    assert.ok(peakActive <= 3, `Expected peak concurrency <= 3, got ${peakActive}`);
    for (const ts of serverPresigns) {
      const windowCount = serverPresigns.filter((other) => other >= ts && other < ts + 1000).length;
      assert.ok(windowCount <= 4, `Expected <= 4 presigns in 1000ms window, got ${windowCount}`);
    }
  });

  it("retries 429 rate-limit responses and cancels queued uploads immediately on abort", async () => {
    let clock = 50_000;
    const scheduler = createStudioUploadScheduler({
      maxRetries: 3,
      baseRetryDelayMs: 1150,
      now: () => clock,
      sleep: async (ms, signal) => {
        if (signal?.aborted)
          throw Object.assign(new Error("Upload aborted"), { name: "AbortError" });
        clock += ms;
      },
    });

    const serverPresigns: number[] = [clock - 200, clock - 150, clock - 100, clock - 50, clock];
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        scheduler.run(async ({ acquirePresignSlot }) => {
          await acquirePresignSlot();
          const inSecond = serverPresigns.filter((ts) => ts > clock - 1000).length;
          if (inSecond >= 5) {
            throw new ApiError(
              "Upload rate limit exceeded. Wait a moment and try again.",
              "RATE_LIMITED",
              undefined,
              429,
            );
          }
          serverPresigns.push(clock);
          return `ok-${index}`;
        }),
      ),
    );
    assert.equal(results.length, 6);
    assert.equal(
      isRetryableStudioUploadError(
        new ApiError("Hourly upload limit exceeded", "RATE_LIMITED", undefined, 429),
      ),
      false,
    );

    const abortScheduler = createStudioUploadScheduler({ maxConcurrent: 1 });
    let releaseFirst = () => {};
    const firstHold = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const firstTask = abortScheduler.run(async () => {
      await firstHold;
      return "first";
    });
    const controller = new AbortController();
    let presignFired = false;
    const queuedTask = abortScheduler.run(async ({ acquirePresignSlot }) => {
      presignFired = true;
      await acquirePresignSlot();
      return "queued";
    }, controller.signal);
    controller.abort();
    await assert.rejects(queuedTask, (error: unknown) => isAbortUploadError(error));
    assert.equal(presignFired, false);
    releaseFirst();
    assert.equal(await firstTask, "first");

    let headSleepClock = 1_000;
    let releaseHeadSleep = () => {};
    let headSleepingResolve = () => {};
    const headSleeping = new Promise<void>((resolve) => {
      headSleepingResolve = resolve;
    });
    const chainScheduler = createStudioUploadScheduler({
      maxConcurrent: 2,
      maxPresignsPerSecond: 1,
      secondWindowMs: 1000,
      now: () => headSleepClock,
      sleep: (_ms, signal) =>
        new Promise<void>((resolve, reject) => {
          headSleepingResolve();
          const onAbort = () =>
            reject(Object.assign(new Error("Upload aborted"), { name: "AbortError" }));
          signal?.addEventListener("abort", onAbort, { once: true });
          releaseHeadSleep = () => {
            signal?.removeEventListener("abort", onAbort);
            headSleepClock += 1000;
            resolve();
          };
        }),
    });
    await chainScheduler.run(async ({ acquirePresignSlot }) => {
      await acquirePresignSlot();
    });
    const headTask = chainScheduler.run(async ({ acquirePresignSlot }) => {
      await acquirePresignSlot();
      return "head";
    });
    await headSleeping;
    const behindController = new AbortController();
    let enteredBehindPresign = () => {};
    const behindEntered = new Promise<void>((resolve) => {
      enteredBehindPresign = resolve;
    });
    const behindTask = chainScheduler.run(async ({ acquirePresignSlot }) => {
      enteredBehindPresign();
      await acquirePresignSlot();
      return "behind";
    }, behindController.signal);
    await behindEntered;
    const clockBeforeAbort = headSleepClock;
    behindController.abort();
    await assert.rejects(behindTask, (error: unknown) => isAbortUploadError(error));
    assert.equal(headSleepClock, clockBeforeAbort);
    releaseHeadSleep();
    assert.equal(await headTask, "head");
  });
});
