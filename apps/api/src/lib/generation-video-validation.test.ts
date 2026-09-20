import { type GenerateVideo, VIDEO_MODEL_LIST } from "@repo/shared";
import { describe, expect, it, vi } from "vitest";

const accessDatabase = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("Invalid video must not reach database access");
  }),
);
vi.mock("../db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../db")>()),
  db: { select: accessDatabase, insert: accessDatabase, transaction: accessDatabase },
}));

// Audit persistence is intentionally allowed for rejected requests. This suite guards
// task/billing database access; security-audit.test.ts verifies the separate audit write.
vi.mock("./security-audit", () => ({ recordSecurityEvent: vi.fn(async () => undefined) }));

import { buildVideoDescription } from "../routes/agent/tool-registry-models";
import { prepareStoredGenerationTaskSubmission } from "./generation-task-resubmission";
import { submitGenerationTask } from "./generation-task-service";
import { assertVideoGenerationParameters } from "./generation-task-service-helpers";

const request: GenerateVideo = {
  projectId: "00000000-0000-4000-8000-000000000001",
  prompt: "Animate the product",
  model: "veo-3.1-fast-generate-preview",
  duration: 4,
  aspectRatio: "16:9",
};
const aiService = { canExecuteModel: vi.fn(() => true), canExecuteProvider: vi.fn(() => true) };

describe("video generation model contract", () => {
  it.each([
    [{ duration: 5 }, "duration"],
    [{ duration: 0 }, "duration"],
    [{ duration: 4.5 }, "duration"],
    [{ aspectRatio: "1:1" }, "aspectRatio"],
    [{ model: "seedance-2.0-fast", resolution: "1080p" }, "resolution"],
    [
      { referenceImages: ["https://example.com/1.png", "https://example.com/2.png"] },
      "referenceImages",
    ],
    [{ model: "kling-v3-pro", videoInputMode: "start-end" }, "videoInputMode"],
    [{ model: "seedance-2.0-fast", videoInputMode: "start-end" }, "startImage"],
    [
      {
        model: "seedance-2.0-fast",
        startImage: "https://example.com/1.png",
        endImage: "https://example.com/2.png",
        referenceImages: ["https://example.com/3.png"],
      },
      "referenceImages",
    ],
    [
      {
        startImage: "https://example.com/1.png",
        referenceImages: ["https://example.com/2.png"],
      },
      "referenceImages",
    ],
  ] as const)("rejects incompatible parameters %j", (patch, field) => {
    expect(() =>
      assertVideoGenerationParameters({ ...request, ...patch } as GenerateVideo),
    ).toThrow(
      expect.objectContaining({
        status: 400,
        code: "INVALID_VIDEO_PARAMETERS",
        details: expect.objectContaining({ field }),
      }),
    );
  });

  it("accepts every registered duration unchanged and advertises the same contract", () => {
    const description = buildVideoDescription();
    for (const model of VIDEO_MODEL_LIST) {
      expect(description).toContain(
        `${model.id}: durations ${model.supportedDurations.join("/")} seconds`,
      );
      for (const duration of model.supportedDurations) {
        const input = { ...request, model: model.id, duration };
        const snapshot = structuredClone(input);
        expect(() => assertVideoGenerationParameters(input)).not.toThrow();
        expect(input).toEqual(snapshot);
      }
    }
  });

  it.each(["agent", "ui", "marketing_tool"] as const)(
    "rejects %s submissions before task creation, billing or dispatch",
    async (source) => {
      await expect(
        submitGenerationTask({
          type: "video_generate",
          source,
          userId: "user-1",
          projectId: request.projectId,
          aiService,
          request: { ...request, duration: 5 },
        }),
      ).rejects.toMatchObject({
        code: "INVALID_VIDEO_PARAMETERS",
        details: { field: "duration", supported: [4, 6, 8] },
      });
      expect(accessDatabase).not.toHaveBeenCalled();
      expect(aiService.canExecuteProvider).not.toHaveBeenCalled();
    },
  );

  it("rejects invalid stored video retries before quoting or reserving again", async () => {
    await expect(
      prepareStoredGenerationTaskSubmission({
        task: {
          type: "video_generate",
          providerModel: request.model,
          requestPayload: { ...request, duration: 5 },
        },
        aiService,
        effectiveTier: "pro",
      }),
    ).rejects.toMatchObject({ code: "INVALID_VIDEO_PARAMETERS", details: { field: "duration" } });
    expect(accessDatabase).not.toHaveBeenCalled();
    expect(aiService.canExecuteProvider).not.toHaveBeenCalled();
  });
});
