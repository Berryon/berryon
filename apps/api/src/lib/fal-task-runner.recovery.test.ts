import { eq } from "drizzle-orm";
import { afterEach, expect, it, vi } from "vitest";
import { db } from "../db";
import { generationAttempts, generationTasks } from "../db/schema";
import { setupFalTaskRunner as setup } from "../test/fal-task-runner-fixture";
import { beginProviderSubmission, MAX_CHECKPOINT_BYTES } from "../worker/delivery-checkpoint";
import * as finalization from "./generation-task-finalization";
import * as mediaContext from "./media-byok-context";

afterEach(() => vi.restoreAllMocks());

it("recovers an oversized video after real settlement and cleanup lock timeouts", async () => {
  const { claim, runner, aiService, storage, current, refunds } = await setup("video_generate");
  const video = vi.spyOn(aiService, "generateVideo").mockResolvedValue({
    videoData: Buffer.alloc(MAX_CHECKPOINT_BYTES + 1),
    mimeType: "video/mp4",
    durationMs: 100,
    providerRequestId: "request-locked",
  });
  const first = (await claim())!;
  await db.transaction(async (tx) => {
    await tx.select().from(generationTasks).where(eq(generationTasks.id, first.id)).for("update");
    expect(await runner()(first)).toEqual({ status: "deferred" });
    const [attempt] = await tx.select().from(generationAttempts);
    expect(JSON.stringify(attempt.providerOutputs).length).toBeLessThan(2048);
    expect(attempt.status).toBe("succeeded");
  });
  expect(await current()).toMatchObject({ status: "running", reservationStatus: "reserved" });
  expect(await runner()((await claim())!)).toEqual({ status: "succeeded" });
  expect(await current()).toMatchObject({
    providerRequestId: "request-locked",
    reservationStatus: "consumed",
    results: [{ url: expect.stringContaining(storage.getUploadCalls()[0].key) }],
  });
  expect(video).toHaveBeenCalledOnce();
  expect(storage.getUploadCalls()).toHaveLength(1);
  expect(storage.getDeleteCalls()).toEqual([]);
  expect(await refunds()).toHaveLength(0);
});

it("only reopens generation after an explicit retryable provider error", async () => {
  const { claim, runner, aiService, repository } = await setup();
  const first = (await claim())!;
  vi.spyOn(aiService, "generateImages").mockRejectedValueOnce(
    Object.assign(new Error("rate limited"), { status: 429 }),
  );
  expect(await runner()(first)).toMatchObject({
    status: "retryable",
    errorCode: "PROVIDER_RETRYABLE",
  });
  await repository.requeueTask(first);
  aiService.setFailure(false);
  expect(await runner()((await claim())!)).toEqual({ status: "succeeded" });
});

it("refunds once if the worker disappears after dispatch without publishing a result", async () => {
  const { claim, runner, aiService, refunds } = await setup();
  const first = (await claim())!;
  const { beginProviderSubmission } = await import("../worker/delivery-checkpoint");
  expect(await beginProviderSubmission(first)).toBe("saved");
  expect(await beginProviderSubmission(first)).toBe("lost");
  expect(await runner()((await claim())!)).toMatchObject({ status: "failed" });
  expect(aiService.getGenerateCalls()).toHaveLength(0);
  expect(await refunds()).toMatchObject([{ amountMicroUsd: 50 }]);
});

it("does not submit a new APIMart generation when a completed result download returns 429", async () => {
  const { claim, runner, aiService, refunds, current } = await setup(
    "image_generate",
    1,
    "apimart",
  );
  const { ApimartImageGenerationAdapter } = await import("./apimart-image-adapter");
  let posts = 0;
  let downloads = 0;
  const adapter = new ApimartImageGenerationAdapter({
    apiKey: "test",
    pollIntervalMs: 1,
    fetch: async (url, init) => {
      if (init?.method === "POST")
        return Response.json({ code: 200, data: [{ task_id: `task-${++posts}` }] });
      if (url.includes("/tasks/"))
        return Response.json({
          code: 200,
          data: {
            status: "completed",
            result: { images: [{ url: "https://example.org/result.png" }] },
          },
        });
      downloads++;
      return new Response("busy", { status: 429 });
    },
  });
  vi.spyOn(aiService, "generateImages").mockImplementation((params) =>
    adapter.generateImages(params),
  );
  const run = runner();
  await run((await claim())!);
  const next = await claim();
  if (next) await run(next);
  expect(downloads).toBeGreaterThan(0);
  expect(posts).toBe(1);
  expect(await current()).toMatchObject({ status: "failed", reservationStatus: "refunded" });
  expect(await refunds()).toHaveLength(1);
});

it("recovers a timed-out fal subscription through the runner without cancellation or a second POST", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("FAL_KEY", "runner-test");
  const transport = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ request_id: "paid" }))
    .mockResolvedValueOnce(Response.json({ status: "IN_PROGRESS" }))
    .mockResolvedValueOnce(Response.json({ status: "COMPLETED" }))
    .mockResolvedValueOnce(
      Response.json({ images: [{ url: "https://example.org/output", width: 120, height: 80 }] }),
    );
  vi.stubGlobal("fetch", transport);
  try {
    const { claim, runner, aiService, repository, current } = await setup();
    const utils = await import("./fal-ai-utils");
    vi.spyOn(utils, "downloadFalMedia").mockResolvedValue(Buffer.from("result"));
    const generate = vi.spyOn(aiService, "generateImages").mockImplementation(async () => {
      await mediaContext.getFalClient().subscribe("fal-ai/nano-banana-2", {
        input: { prompt: "test" },
        timeout: 50,
        pollInterval: 1000,
      });
      throw new Error("expected SDK timeout");
    });
    const first = (await claim())!;
    const result = await runner()(first);
    expect(result).toMatchObject({ status: "retryable", errorCode: "PROVIDER_RECOVERY_RETRY" });
    await repository.requeueTask(first);
    expect(await runner()((await claim())!)).toEqual({ status: "succeeded" });
    expect(await current()).toMatchObject({
      status: "succeeded",
      providerRequestId: "paid",
      attemptCount: 2,
    });
    expect(generate).toHaveBeenCalledOnce();
    expect(transport.mock.calls.map(([, init]) => init?.method)).toEqual([
      "POST",
      "GET",
      "GET",
      "GET",
    ]);
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});

it("records a storage failure if an oversized paid result stays unwritable until the deadline", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("APIMART_API_KEY", "storage-test");
  try {
    const { claim, runner, aiService, repository, current, storage } = await setup(
      "video_generate",
      1,
      "apimart",
    );
    const generate = vi.spyOn(aiService, "generateVideo").mockResolvedValue({
      videoData: Buffer.alloc(MAX_CHECKPOINT_BYTES + 1),
      mimeType: "video/mp4",
      durationMs: 10,
      providerRequestId: "paid",
    });
    storage.setFailure(true);
    const first = (await claim())!;
    const result = await runner()(first);
    if (result.status !== "retryable") throw new Error("expected storage retry");
    await repository.requeueTask(first, result);
    await db
      .update(generationAttempts)
      .set({ providerDeadlineAt: new Date(0) })
      .where(eq(generationAttempts.taskId, first.id));
    expect(await runner()((await claim())!)).toMatchObject({
      status: "failed",
      errorCode: "GENERATION_STORAGE_FAILED",
    });
    expect(await current()).toMatchObject({
      status: "failed",
      errorMessage: expect.stringContaining("disk space"),
    });
    expect(generate).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllEnvs();
  }
});

it.each(["extend", "edit", "unknown"])(
  "handles a saved HappyWan %s without touching missing inputs",
  async (tool) => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    vi.stubEnv("APIMART_API_KEY", "edit-test");
    try {
      const { claim, current, runner, aiService } = await setup("video_edit", 1, "apimart");
      const original = (await current())!;
      await db
        .update(generationTasks)
        .set({
          providerModel: "happywan",
          requestPayload: {
            operation: "video_edit",
            inputPreparation: "media-v1",
            metadata: { preparedInputUrls: ["https://img.berryon.ai/projects/missing.png"] },
            payload: {
              ...original.requestPayload,
              model: "happywan",
              tool,
              frames: 120,
              ...(tool === "extend" && { seconds: 3 }),
            },
          },
        })
        .where(eq(generationTasks.id, original.id));
      const first = (await claim())!;
      expect(await beginProviderSubmission(first)).toBe("saved");
      await finalization.recordGenerationTaskProviderRequestId(first, "paid", {
        requestId: "paid",
        credentials: mediaContext.credentialFingerprint("apimart")!,
      });
      const adapter = await import("./apimart-video-adapter");
      const download = vi
        .spyOn(adapter.ApimartVideoGenerationAdapter.prototype, "downloadCompletedVideo")
        .mockResolvedValue({
          videoData: Buffer.from("video"),
          mimeType: "video/mp4",
          durationMs: 1,
          providerRequestId: "paid",
        });
      const edit = vi.spyOn(aiService, "editVideo");
      const result = await runner()((await claim())!);
      expect(edit).not.toHaveBeenCalled();
      if (tool === "unknown") {
        expect(result).toMatchObject({
          status: "failed",
          errorCode: "PROVIDER_RECOVERY_UNSUPPORTED",
        });
        expect(await current()).toMatchObject({ status: "failed", providerRequestId: "paid" });
        expect(download).not.toHaveBeenCalled();
        return;
      }
      expect(result).toEqual({ status: "succeeded" });
      expect(download).toHaveBeenCalledExactlyOnceWith(
        "paid",
        expect.any(Number),
        expect.any(Number),
      );
      expect(await current()).toMatchObject({ results: [{ width: 1280, height: 720 }] });
    } finally {
      vi.unstubAllEnvs();
    }
  },
);

it("settles an unknown paid image operation without retrying or parsing it again for refunds", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  try {
    const { claim, current, runner, aiService } = await setup();
    const original = (await current())!;
    await db
      .update(generationTasks)
      .set({ requestPayload: { operation: "future", payload: {} } })
      .where(eq(generationTasks.id, original.id));
    const first = (await claim())!;
    expect(await beginProviderSubmission(first)).toBe("saved");
    await finalization.recordGenerationTaskProviderRequestId(first, "paid");
    expect(await runner()((await claim())!)).toMatchObject({
      status: "failed",
      errorCode: "PROVIDER_RECOVERY_UNSUPPORTED",
    });
    expect(await current()).toMatchObject({
      status: "failed",
      providerRequestId: "paid",
      reservationStatus: "refunded",
    });
    expect(aiService.getGenerateCalls()).toHaveLength(0);
  } finally {
    vi.unstubAllEnvs();
  }
});
