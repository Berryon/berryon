import { afterEach, describe, expect, it, vi } from "vitest";
import type { PreparedAttempt, WorkflowTaskRecord } from "../../workflow/contracts";
import { ServiceBindingMaterializer } from "./materializer";

const task: WorkflowTaskRecord = {
  taskId: "7a6b2208-e21a-448b-a859-94e2aca142d7",
  status: "running",
  provider: "fal",
  providerModel: "nano-banana-2",
  requestPayload: {},
  stateVersion: 2,
  cancellationRequestedAt: null,
};
const attempt: PreparedAttempt = {
  attemptId: "726c5c20-6bdf-4a4d-8fa6-3dc42caac4df",
  attemptNumber: 1,
  submissionKey: "submission-1",
  providerEndpoint: "fal-ai/nano-banana-2",
  inputFingerprint: "0".repeat(64),
  providerRequestId: "fal-request-1",
  providerDeadlineAt: "2026-08-18T01:00:00.000Z",
  pollCount: 1,
};

afterEach(() => vi.useRealTimers());

describe("ServiceBindingMaterializer", () => {
  it("stores a replayable clean base and returns just the composed PNG", async () => {
    const logo = {
      logoUrl: "https://cdn.berryon.ai/assets/mark.png",
      anchor: "bottom-left",
      widthFraction: 0.2,
      marginFraction: 0.04,
    };
    const asset = {
      width: 512,
      height: 512,
      fileSize: 2000,
      mimeType: "image/png",
      mediaType: "image",
    };
    const baseKey = `generation-results/${task.taskId}/${attempt.attemptId}-logo/0`;
    const stagedKey = baseKey.replace("generation-results/", "generation-prepared/");
    const finalKey = `generation-results/${task.taskId}/${attempt.attemptId}/0`;
    const materialize = vi
      .fn()
      .mockResolvedValueOnce({ status: "succeeded", artifacts: [{ ...asset, r2Key: stagedKey }] })
      .mockResolvedValueOnce({ status: "succeeded", artifacts: [{ ...asset, r2Key: baseKey }] })
      .mockResolvedValueOnce({ status: "succeeded", artifacts: [{ ...asset, r2Key: finalKey }] });
    const sha256 = "f".repeat(64);
    const previewLogo = vi.fn().mockResolvedValue({ jpeg: Uint8Array.of(1, 2, 3).buffer, sha256 });
    const review = vi.fn().mockResolvedValue({ kind: "clear" });
    const adapter = new ServiceBindingMaterializer(
      { materialize, previewLogo },
      "https://cdn.berryon.ai",
    );
    const input = {
      task: { ...task, requestPayload: { metadata: { exactLogo: logo } } },
      attempt,
      outputs: [{ index: 0, mediaType: "image" as const, sourceUrl: "https://fal.media/art" }],
    };
    const { reviewedDigests } = await adapter.reviewComposition(input, { review });
    expect(previewLogo).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceUrl: `https://cdn.berryon.ai/${stagedKey}`,
        exactLogo: logo,
      }),
    );
    expect(review).toHaveBeenCalledWith({
      outputs: [{ index: 0, mediaType: "image", sourceUrl: "data:image/jpeg;base64,AQID" }],
    });
    const artifacts = await adapter.materialize({ ...input, reviewedDigests });
    expect(materialize.mock.calls[0][0]).toMatchObject({
      purpose: "input",
      outputs: [{ sourceUrl: "https://fal.media/art" }],
    });
    expect(materialize.mock.calls[1][0]).toMatchObject({
      outputs: [{ sourceUrl: `https://cdn.berryon.ai/${stagedKey}` }],
    });
    expect(materialize.mock.calls[2][0]).toMatchObject({
      outputs: [
        {
          sourceUrl: `https://cdn.berryon.ai/${baseKey}`,
          exactLogo: logo,
          reviewedSha256: sha256,
          imageFormat: "logo-png",
        },
      ],
    });
    expect(artifacts).toEqual([{ ...asset, r2Key: finalKey }]);
  });
  it("forwards a generated layer preview while retaining its editable result metadata", async () => {
    const layerRender = {
      width: 100,
      height: 50,
      content: {
        kind: "vector" as const,
        color: "#abcdef",
        borderRadius: 5,
        borderWidth: 0,
        borderColor: "#00000000",
      },
    };
    const layerMetadata = {
      layerType: "subject" as const,
      layerIndex: 0,
      bbox: { x: 0, y: 0, w: 1, h: 1 },
      editable: layerRender.content,
    };
    const materialize = vi.fn().mockResolvedValue({
      status: "succeeded",
      artifacts: [
        {
          r2Key: `generation-results/${task.taskId}/${attempt.attemptId}/0`,
          mediaType: "image",
          width: 100,
          height: 50,
          fileSize: 100,
          mimeType: "image/png",
        },
      ],
    });
    const artifacts = await new ServiceBindingMaterializer({ materialize }).materialize({
      task,
      attempt,
      outputs: [{ index: 0, mediaType: "image", layerRender, layerMetadata }],
    });
    expect(materialize).toHaveBeenCalledWith({
      deadlineAt: expect.any(Number),
      taskId: task.taskId,
      attemptId: attempt.attemptId,
      outputs: [{ index: 0, mediaType: "image", imageFormat: "preserve", layerRender }],
    });
    expect(artifacts[0]?.layerMetadata).toEqual(layerMetadata);
  });
  it.each(["image/jpeg", "image/png", "image/webp"])(
    "preserves %s result metadata and requests format preservation",
    async (mimeType) => {
      const materialize = vi.fn().mockResolvedValue({
        status: "succeeded",
        artifacts: [
          {
            r2Key: `generation-results/${task.taskId}/${attempt.attemptId}/0`,
            mediaType: "image",
            width: 1024,
            height: 1024,
            fileSize: 100,
            mimeType,
          },
        ],
      });
      const adapter = new ServiceBindingMaterializer({ materialize });
      const outputs = [
        {
          sourceUrl: "https://fal.media/output.png",
          mediaType: "image" as const,
          index: 0,
        },
      ];

      await expect(adapter.materialize({ task, attempt, outputs })).resolves.toMatchObject([
        { mimeType },
      ]);
      expect(materialize).toHaveBeenCalledWith({
        deadlineAt: expect.any(Number),
        taskId: task.taskId,
        attemptId: attempt.attemptId,
        outputs: outputs.map((output) => ({ ...output, imageFormat: "preserve" })),
      });
    },
  );

  it("aligns by provider index and keeps business metadata without trusting provider dimensions", async () => {
    const backgroundLayer = {
      layerType: "background" as const,
      layerIndex: 0,
      bbox: { x: 0, y: 0, w: 1, h: 1 },
      name: "Background",
    };
    const subjectLayer = {
      layerType: "subject" as const,
      layerIndex: 1,
      bbox: { x: 0.2, y: 0.1, w: 0.4, h: 0.7 },
      name: "Subject",
    };
    const outputs = [
      {
        sourceUrl: "https://fal.media/video.mp4",
        mediaType: "video" as const,
        index: 2,
        width: 1280,
        height: 720,
        duration: 6,
        layerMetadata: subjectLayer,
      },
      {
        sourceUrl: "https://fal.media/background.png",
        mediaType: "image" as const,
        index: 0,
        layerMetadata: backgroundLayer,
      },
    ];
    const materialize = vi.fn().mockResolvedValue({
      status: "succeeded",
      artifacts: [
        {
          r2Key: `generation-results/${task.taskId}/${attempt.attemptId}/2`,
          mediaType: "video",
          width: 1,
          height: 1,
          duration: 1,
          fileSize: 100,
          mimeType: "video/mp4",
          layerMetadata: { name: "container-injected" },
        },
        {
          r2Key: `generation-results/${task.taskId}/${attempt.attemptId}/0`,
          mediaType: "image",
          width: 1024,
          height: 1024,
          fileSize: 101,
          mimeType: "image/png",
          layerMetadata: { name: "container-injected" },
        },
      ],
    });

    const artifacts = await new ServiceBindingMaterializer({ materialize }).materialize({
      task,
      attempt,
      outputs,
    });

    expect(materialize).toHaveBeenCalledWith({
      deadlineAt: expect.any(Number),
      taskId: task.taskId,
      attemptId: attempt.attemptId,
      outputs: [
        {
          sourceUrl: "https://fal.media/background.png",
          mediaType: "image",
          imageFormat: "preserve",
          index: 0,
        },
        {
          sourceUrl: "https://fal.media/video.mp4",
          mediaType: "video",
          index: 2,
        },
      ],
    });
    expect(artifacts).toEqual([
      {
        r2Key: `generation-results/${task.taskId}/${attempt.attemptId}/0`,
        mediaType: "image",
        width: 1024,
        height: 1024,
        fileSize: 101,
        mimeType: "image/png",
        layerMetadata: backgroundLayer,
      },
      {
        r2Key: `generation-results/${task.taskId}/${attempt.attemptId}/2`,
        mediaType: "video",
        width: 1,
        height: 1,
        duration: 1,
        fileSize: 100,
        mimeType: "video/mp4",
        layerMetadata: subjectLayer,
      },
    ]);
  });

  it("batches layer outputs with one shared deadline", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    const outputs = Array.from({ length: 9 }, (_, index) => ({
      sourceUrl: `https://fal.media/layer-${index}.png`,
      mediaType: "image" as const,
      index,
    }));
    const materialize = vi.fn((input: unknown) => {
      const request = input as {
        taskId: string;
        attemptId: string;
        outputs: Array<{ mediaType: "image"; index: number }>;
      };
      vi.setSystemTime(Date.now() + 25_000);
      return Promise.resolve({
        status: "succeeded",
        artifacts: request.outputs.map((output) => ({
          r2Key: `generation-results/${request.taskId}/${request.attemptId}/${output.index}`,
          mediaType: output.mediaType,
          width: 1024,
          height: 1024,
          fileSize: 100,
          mimeType: "image/png",
        })),
      });
    });

    const artifacts = await new ServiceBindingMaterializer({ materialize }).materialize({
      task,
      attempt,
      outputs,
    });

    expect(materialize).toHaveBeenCalledTimes(2);
    expect(
      materialize.mock.calls.map(([input]) => (input as { outputs: unknown[] }).outputs.length),
    ).toEqual([8, 1]);
    expect(artifacts).toHaveLength(9);
    expect(
      materialize.mock.calls.map(([input]) => (input as { deadlineAt: number }).deadlineAt),
    ).toEqual([1_240_000, 1_240_000]);
  });

  it.each([
    { status: "running" as const, elapsed: 290_000, remaining: 10_000 },
    { status: "failed" as const, elapsed: 600_000, remaining: 240_000 },
    { status: "failed" as const, elapsed: 86_395_000, remaining: 5_000 },
  ])(
    "bounds $status materialization by the delivery or recovery deadline",
    async ({ status, elapsed, remaining }) => {
      vi.useFakeTimers();
      vi.setSystemTime(100_000_000);
      const materialize = vi.fn(() => new Promise(() => {}));
      const pending = new ServiceBindingMaterializer({ materialize }).materialize({
        task: {
          ...task,
          status,
          type: "image_generate",
          createdAt: new Date(Date.now() - elapsed).toISOString(),
          ...(status === "failed"
            ? { errorCode: "generation_delivery_timeout", creditsReservationStatus: "refunded" }
            : {}),
        },
        attempt,
        outputs: [{ sourceUrl: "https://fal.media/output.png", mediaType: "image", index: 0 }],
      });
      const rejected = expect(pending).rejects.toThrow("media materialization timed out");
      expect(materialize).toHaveBeenCalledWith(
        expect.objectContaining({ deadlineAt: 100_000_000 + remaining }),
      );
      await vi.advanceTimersByTimeAsync(remaining);
      await rejected;
    },
  );

  it("does not start another batch after the shared deadline expires", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    const materialize = vi.fn(async () => {
      vi.setSystemTime(1_240_001);
      return { status: "succeeded", artifacts: [] };
    });
    await expect(
      new ServiceBindingMaterializer({ materialize }).materialize({
        task,
        attempt,
        outputs: Array.from({ length: 9 }, (_, index) => ({
          index,
          mediaType: "image",
          sourceUrl: "https://fal.media/output.png",
        })),
      }),
    ).rejects.toThrow("media materialization timed out");
    expect(materialize).toHaveBeenCalledTimes(1);
  });

  it("fails closed on empty outputs", async () => {
    const materialize = vi.fn();
    await expect(
      new ServiceBindingMaterializer({ materialize }).materialize({ task, attempt, outputs: [] }),
    ).rejects.toThrow("provider outputs must not be empty");
    expect(materialize).not.toHaveBeenCalled();
  });

  it("fails closed on unsupported or malformed responses", async () => {
    const outputs = [
      {
        sourceUrl: "https://fal.media/output.png",
        mediaType: "image" as const,
        index: 0,
      },
    ];
    await expect(
      new ServiceBindingMaterializer({
        materialize: async () => ({
          status: "unsupported",
          code: "image_materialization_unsupported",
          message: "unsupported",
        }),
      }).materialize({ task, attempt, outputs }),
    ).rejects.toThrow("does not support");
    await expect(
      new ServiceBindingMaterializer({
        materialize: async () => ({ status: "succeeded", artifacts: [] }),
      }).materialize({ task, attempt, outputs }),
    ).rejects.toThrow();
  });

  it("batches deterministic indexes when discarding a terminal task's outputs", async () => {
    const discard = vi.fn().mockImplementation((input: unknown) => {
      const request = input as { indexes: number[] };
      return Promise.resolve({ status: "discarded", deleted: request.indexes.length });
    });
    const adapter = new ServiceBindingMaterializer({ materialize: vi.fn(), discard });
    const indexes = Array.from({ length: 9 }, (_, index) => index);

    await expect(
      adapter.discard({ taskId: task.taskId, attemptId: attempt.attemptId, indexes }),
    ).resolves.toBeUndefined();
    expect(discard.mock.calls.map(([input]) => (input as { indexes: number[] }).indexes)).toEqual([
      [0, 1, 2, 3, 4, 5, 6, 7],
      [8],
    ]);
  });
});

it("binds a pack PNG to the reviewed render and rejects a wrongly sized result", async () => {
  const render = { template: "cutout-white", revision: "1", width: 320, height: 320, text: [] };
  const digest = "f".repeat(64);
  const materialize = vi.fn(async (input: unknown) => {
    const data = input as {
      taskId: string;
      attemptId: string;
      purpose?: string;
      outputs: { render?: unknown; reviewedSha256?: string }[];
    };
    if (data.outputs[0]!.render)
      expect(data.outputs[0]).toMatchObject({ render, reviewedSha256: digest });
    const prefix = data.purpose === "input" ? "generation-prepared" : "generation-results";
    return {
      status: "succeeded",
      artifacts: [
        {
          r2Key: prefix + "/" + data.taskId + "/" + data.attemptId + "/0",
          mediaType: "image",
          width: 100,
          height: 320,
          fileSize: 2000,
          mimeType: "image/png",
        },
      ],
    };
  });
  const previewLogo = vi.fn().mockResolvedValue({ jpeg: Uint8Array.of(1).buffer, sha256: digest });
  const adapter = new ServiceBindingMaterializer(
    { materialize, previewLogo },
    "https://img.berryon.ai",
  );
  const input = {
    task: {
      ...task,
      requestPayload: { metadata: { deliverable: { id: task.taskId, slotKey: "hero.1", render } } },
    },
    attempt,
    outputs: [{ index: 0, mediaType: "image" as const, sourceUrl: "https://fal.media/cutout" }],
  };
  const review = await adapter.reviewComposition(input, {
    review: async () => ({ kind: "clear" }),
  });
  expect(previewLogo).toHaveBeenCalledWith(expect.objectContaining({ render }));
  await expect(
    adapter.materialize({ ...input, reviewedDigests: review.reviewedDigests }),
  ).rejects.toThrow("export contract");
});
