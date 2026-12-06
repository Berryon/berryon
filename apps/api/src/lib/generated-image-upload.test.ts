import sharp from "sharp";
import { beforeEach, expect, it, vi } from "vitest";
import { MockAIService, MockR2Service } from "../test/mocks";
import { createFalTaskRunner } from "./fal-task-runner";
import { resolveOutputModerationFailure } from "./generation-output-moderation";
import {
  finalizeGenerationTaskFailure,
  finalizeGenerationTaskSuccess,
} from "./generation-task-finalization";
import {
  type ClaimedTaskExecutionPayload,
  type GenerationTaskRecord,
  GenerationTaskRepository,
} from "./generation-task-repository";

vi.mock("../db", () => ({ db: {} }));
vi.mock("./generation-task-finalization", () => ({
  finalizeGenerationTaskFailure: vi.fn(),
  finalizeGenerationTaskSuccess: vi.fn(),
}));
vi.mock("./generation-output-moderation", () => ({ resolveOutputModerationFailure: vi.fn() }));

const task: ClaimedTaskExecutionPayload = {
  id: "task",
  userId: "owner",
  projectId: "project",
  status: "running",
  type: "image_generate",
  provider: "fal",
  providerModel: "nano-banana-2",
  providerTaskId: null,
  creditsReserved: 50,
  attemptCount: 1,
  requestPayload: {
    operation: "generate",
    payload: { prompt: "Poster", model: "nano-banana-2" },
    metadata: {
      exactLogo: {
        anchor: "center",
        widthFraction: 0.5,
        marginFraction: 0,
        logoUrl: "https://cdn.berryon.ai/assets/mark.png",
      },
    },
  },
};

async function fixture() {
  const ai = new MockAIService();
  const r2 = new MockR2Service();
  const png = (background: string) =>
    sharp({ create: { width: 48, height: 48, channels: 3, background } })
      .png()
      .toBuffer();
  const base = await png("white");
  vi.spyOn(ai, "generateImages").mockResolvedValue({
    images: [{ imageData: base, mimeType: "image/png", width: 48, height: 48, durationMs: 1 }],
    totalDurationMs: 1,
  });
  vi.spyOn(r2, "readBytes").mockResolvedValue(await png("black"));
  const upload = vi.spyOn(r2, "upload");
  const discard = vi.spyOn(r2, "delete");
  const runner = createFalTaskRunner({
    aiService: ai,
    r2Service: r2,
    logger: { log: vi.fn() },
    providerConcurrency: { fal: 1, apimart: 1 },
  });
  return { base, upload, discard, run: (input = task) => runner(input) };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(resolveOutputModerationFailure).mockResolvedValue(null);
});

it.each(["GENERATION_OUTPUT_BLOCKED", "GENERATION_OUTPUT_MODERATION_UNAVAILABLE"])(
  "withholds all bytes and settles failure for %s on the flattened image",
  async (errorCode) => {
    const f = await fixture();
    vi.mocked(resolveOutputModerationFailure)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ errorCode, errorMessage: "Withheld" });
    await expect(f.run()).resolves.toMatchObject({ status: "failed", errorCode });
    const calls = vi.mocked(resolveOutputModerationFailure).mock.calls;
    expect(calls[0]![0][0]!.imageData).toEqual(f.base);
    expect(calls[1]![0][0]!.imageData).not.toEqual(f.base);
    expect(calls[1]![1]).toEqual({ requireVerdict: true });
    expect(f.upload).not.toHaveBeenCalled();
    expect(finalizeGenerationTaskFailure).toHaveBeenCalledWith(
      task,
      expect.objectContaining({ errorCode }),
    );
    expect(finalizeGenerationTaskSuccess).not.toHaveBeenCalled();
  },
);

it("owns the approved base and final and removes both on failed settlement", async () => {
  const f = await fixture();
  vi.spyOn(GenerationTaskRepository.prototype, "getTaskById").mockResolvedValueOnce({
    status: "failed",
    results: null,
  } as GenerationTaskRecord);
  vi.mocked(finalizeGenerationTaskSuccess).mockRejectedValueOnce(new Error("lost fence"));
  await expect(f.run()).rejects.toThrow("lost fence");
  const [base, final] = f.upload.mock.calls.map(([input]) => input);
  expect(base!.key).toMatch(/^generation-results\/task\/.+-logo\/0$/);
  expect(base!.data).toEqual(f.base);
  expect(final!.data).toEqual(
    vi.mocked(resolveOutputModerationFailure).mock.calls[1]![0][0]!.imageData,
  );
  expect(f.discard.mock.calls.flat()).toEqual([base!.key, final!.key]);
});

it("preserves committed result and clean base when the settlement acknowledgement is lost", async () => {
  const f = await fixture();
  vi.mocked(finalizeGenerationTaskSuccess).mockRejectedValueOnce(new Error("connection closed"));
  vi.spyOn(GenerationTaskRepository.prototype, "getTaskById").mockImplementationOnce(async () => {
    const input = vi.mocked(finalizeGenerationTaskSuccess).mock.calls[0]![1];
    if (!("images" in input)) throw new Error("expected image settlement");
    return {
      status: "succeeded",
      results: input.images.map((image) => ({
        url: image.r2Url,
        compositionBaseUrl: image.compositionBaseUrl,
      })),
    } as GenerationTaskRecord;
  });
  await expect(f.run()).resolves.toEqual({ status: "succeeded" });
  expect(f.discard).not.toHaveBeenCalled();
});

it("registers the reviewed typeset PNG and retains the provider's exact text-free bytes", async () => {
  const f = await fixture();
  const input = {
    ...task,
    requestPayload: {
      operation: "generate",
      payload: { prompt: "Unlettered paper", model: "nano-banana-2" },
      metadata: {
        exactText: [
          {
            text: "春",
            fontRole: "title",
            anchor: "center",
            weight: "bold",
            color: "#110000",
            lineHeight: 1.2,
            maxWidthFraction: 0.8,
          },
        ],
      },
    },
  };
  await expect(f.run(input)).resolves.toMatchObject({ status: "succeeded" });
  const [base, final] = f.upload.mock.calls.map(([object]) => object);
  expect(base!.key).toMatch(/-text\/0$/);
  expect(base!.data).toEqual(f.base);
  expect(final!.data).not.toEqual(f.base);
  expect(final!.data).toEqual(
    vi.mocked(resolveOutputModerationFailure).mock.calls[1]![0][0]!.imageData,
  );
  expect(finalizeGenerationTaskSuccess).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({
      images: [
        expect.objectContaining({
          r2Key: final!.key,
          compositionBaseUrl: expect.stringContaining(base!.key),
        }),
      ],
    }),
  );
});

it("requires a separate API composition step for external workflow backgrounds", async () => {
  const { assertTextCompositionEngine } = await import("./generation-task-service-helpers");
  expect(() => assertTextCompositionEngine("cloudflare_workflow", true)).toThrow(/baseReferenceId/);
  expect(() => assertTextCompositionEngine("legacy_worker", true)).not.toThrow();
  expect(() => assertTextCompositionEngine("cloudflare_workflow", false)).not.toThrow();
});
