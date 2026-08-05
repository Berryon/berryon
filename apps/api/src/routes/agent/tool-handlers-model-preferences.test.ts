import { beforeEach, describe, expect, it, vi } from "vitest";

const mockSubmitGenerationTask = vi.hoisted(() => vi.fn());

vi.mock("../../lib/generation-task-service", () => ({
  submitGenerationTask: (...args: unknown[]) => mockSubmitGenerationTask(...args),
}));

import { handleGenerateImage, handleGenerateVideo } from "./tool-handlers";

const stream = { writeSSE: vi.fn().mockResolvedValue(undefined) };
const baseContext = {
  runId: "00000000-0000-4000-8000-000000000001",
  userId: "user-1",
  projectId: "project-1",
  aiService: {},
  referenceImages: [],
  toolResultTexts: [],
};

describe("generation tool model preferences", () => {
  beforeEach(() => {
    mockSubmitGenerationTask.mockReset();
    mockSubmitGenerationTask.mockResolvedValue({ id: "task-1" });
    stream.writeSSE.mockClear();
  });

  it("uses an image model requested from the allowlist", async () => {
    await handleGenerateImage(
      {
        toolUseId: "toolu_image",
        name: "generate_image",
        input: {
          prompt: "Editorial product poster",
          aspectRatio: "4:5",
          modelId: "midjourney-v8.2",
        },
      },
      stream,
      {
        ...baseContext,
        generationOverrides: {
          imageModelId: "nano-banana-2",
          imageModelIds: ["gpt-image-2", "midjourney-v8.2"],
        },
      } as any,
    );

    expect(mockSubmitGenerationTask).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({
          agent: {
            runId: baseContext.runId,
            toolCallId: "toolu_image",
            toolName: "generate_image",
          },
        }),
        request: expect.objectContaining({ model: "midjourney-v8.2" }),
      }),
    );
  });

  it("ignores a disallowed image model and uses the first allowed model", async () => {
    await handleGenerateImage(
      {
        toolUseId: "toolu_image",
        name: "generate_image",
        input: {
          prompt: "Editorial product poster",
          aspectRatio: "4:5",
          modelId: "nano-banana-2",
        },
      },
      stream,
      {
        ...baseContext,
        generationOverrides: {
          imageModelId: "nano-banana-2",
          imageModelIds: ["gpt-image-2", "midjourney-v8.2"],
        },
      } as any,
    );

    expect(mockSubmitGenerationTask).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({ model: "gpt-image-2" }),
      }),
    );
  });

  it("uses a video model requested from the allowlist", async () => {
    await handleGenerateVideo(
      {
        toolUseId: "toolu_video",
        name: "generate_video",
        input: {
          prompt: "Slow product reveal",
          aspectRatio: "16:9",
          duration: 5,
          modelId: "seedance-2.0",
        },
      },
      stream,
      {
        ...baseContext,
        generationOverrides: {
          videoModelId: "kling-v3-pro",
          videoModelIds: ["seedance-2.0-fast", "seedance-2.0"],
        },
      } as any,
    );

    expect(mockSubmitGenerationTask).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({ model: "seedance-2.0" }),
      }),
    );
  });
});
