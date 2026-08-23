import {
  browseGenerationTasksSchema,
  cancelGenerationTasksSchema,
  deleteGenerationTasksSchema,
  generationTaskRequestPayloadSchema,
  generationTaskStatusSchema,
  generationTaskSummarySchema,
  generationTaskTypeSchema,
  removeBackgroundSchema,
  retryGenerationTasksSchema,
  statusGenerationTasksSchema,
  submitAwaitingGenerationTasksSchema,
  submitGenerationTaskSchema,
  upscaleImageSchema,
} from "@repo/shared";
import { describe, expect, expectTypeOf, it } from "vitest";
import { db } from "../db";
import { createTestProject, createTestUser } from "../test/setup";
import { generationTasks } from "./schema";

describe("generation task schema contract", () => {
  it("supports the expected task lifecycle statuses and request payloads", () => {
    expect(generationTaskStatusSchema.options).toEqual([
      "awaiting_submission",
      "queued",
      "running",
      "succeeded",
      "failed",
      "cancelled",
    ]);
    expect(generationTaskTypeSchema.options).toEqual([
      "image_generate",
      "video_generate",
      "video_edit",
    ]);

    expect(
      browseGenerationTasksSchema.parse({
        projectId: "00000000-0000-0000-0000-000000000000",
      }),
    ).toEqual({
      projectId: "00000000-0000-0000-0000-000000000000",
      size: 20,
      cursor: null,
      orderBy: "updatedAt",
      directGenerationsOnly: false,
    });

    expect(
      submitGenerationTaskSchema.parse({
        projectId: "00000000-0000-0000-0000-000000000100",
        type: "image_generate",
        requestPayload: { prompt: "cat", aspectRatio: "1:1" },
        provider: "fal",
        providerModel: "nano-banana-2",
      }),
    ).toEqual({
      projectId: "00000000-0000-0000-0000-000000000100",
      type: "image_generate",
      requestPayload: {
        prompt: "cat",
        aspectRatio: "1:1",
        imageSize: "1K",
        model: "nano-banana-2",
        numberOfImages: 1,
      },
      provider: "fal",
      providerModel: "nano-banana-2",
      priority: 0,
    });

    expect(
      statusGenerationTasksSchema.parse({
        taskIds: ["00000000-0000-0000-0000-000000000001"],
      }),
    ).toEqual({
      taskIds: ["00000000-0000-0000-0000-000000000001"],
      includePayload: false,
    });

    expect(
      cancelGenerationTasksSchema.parse({
        taskIds: ["00000000-0000-0000-0000-000000000002"],
      }),
    ).toEqual({
      taskIds: ["00000000-0000-0000-0000-000000000002"],
    });

    expect(
      retryGenerationTasksSchema.parse({
        taskIds: ["00000000-0000-0000-0000-000000000003"],
      }),
    ).toEqual({
      taskIds: ["00000000-0000-0000-0000-000000000003"],
    });

    expect(
      submitAwaitingGenerationTasksSchema.parse({
        taskIds: ["00000000-0000-0000-0000-000000000005"],
      }),
    ).toEqual({
      taskIds: ["00000000-0000-0000-0000-000000000005"],
    });

    expect(
      deleteGenerationTasksSchema.parse({
        taskIds: ["00000000-0000-0000-0000-000000000004"],
      }),
    ).toEqual({
      taskIds: ["00000000-0000-0000-0000-000000000004"],
    });
  });

  it("rejects invalid task ids and payload shapes", () => {
    expect(
      statusGenerationTasksSchema.safeParse({
        taskIds: ["not-a-uuid"],
      }).success,
    ).toBe(false);

    expect(generationTaskRequestPayloadSchema.safeParse(["not-an-object"]).success).toBe(false);

    expect(
      submitGenerationTaskSchema.safeParse({
        projectId: "00000000-0000-0000-0000-000000000100",
        type: "video_generate",
        requestPayload: ["not-an-object"],
        provider: "fal",
        providerModel: "veo-3.1-fast-generate-preview",
      }).success,
    ).toBe(false);
  });

  it("preserves edit-video payload fields when parsing generation task payloads", () => {
    const payload = generationTaskRequestPayloadSchema.parse({
      projectId: "00000000-0000-0000-0000-000000000100",
      prompt: "Make the motion more cinematic",
      videoUrl: "https://example.com/input.mp4",
      inputDuration: 5,
      inputWidth: 1280,
      inputHeight: 720,
      resolution: "720p",
    });

    expect(payload).toMatchObject({
      videoUrl: "https://example.com/input.mp4",
      inputDuration: 5,
      inputWidth: 1280,
      inputHeight: 720,
      model: "happy-horse",
      resolution: "720p",
    });
  });

  it("rejects malformed edit-video-like payloads instead of parsing them as generation", () => {
    const malformedWithoutModel = {
      projectId: "00000000-0000-0000-0000-000000000100",
      prompt: "Make the motion more cinematic",
      videoUrl: "not-a-url",
      inputDuration: 1,
      inputWidth: 0,
      inputHeight: 0,
    };
    const malformedHappyHorse = {
      ...malformedWithoutModel,
      model: "happy-horse",
    };

    expect(generationTaskRequestPayloadSchema.safeParse(malformedWithoutModel).success).toBe(false);
    expect(generationTaskRequestPayloadSchema.safeParse(malformedHappyHorse).success).toBe(false);
  });

  it("rejects tagged malformed edit-video-like payloads", () => {
    const malformedEditPayload = {
      projectId: "00000000-0000-0000-0000-000000000100",
      prompt: "Make the motion more cinematic",
      videoUrl: "not-a-url",
      inputDuration: 1,
      inputWidth: 0,
      inputHeight: 0,
    };

    expect(
      generationTaskRequestPayloadSchema.safeParse({
        operation: "generate",
        payload: malformedEditPayload,
      }).success,
    ).toBe(false);

    expect(
      generationTaskRequestPayloadSchema.safeParse({
        operation: "unknown",
        payload: malformedEditPayload,
      }).success,
    ).toBe(false);
  });

  it("allows projectless tagged fixed-operation payloads without weakening route schemas", () => {
    expect(
      upscaleImageSchema.safeParse({
        imageData: "data:image/png;base64,abc123",
        upscaleFactor: "x2",
      }).success,
    ).toBe(false);
    expect(
      removeBackgroundSchema.safeParse({
        imageData: "data:image/png;base64,abc123",
      }).success,
    ).toBe(false);

    const upscalePayload = generationTaskRequestPayloadSchema.parse({
      operation: "upscale",
      metadata: {
        marketingTool: {
          toolSlug: "ai-image-upscaler",
          promptSlug: "upscale-product-photo",
        },
      },
      payload: {
        imageData: "data:image/png;base64,abc123",
        upscaleFactor: "x4",
      },
    });

    expect(upscalePayload).toMatchObject({
      operation: "upscale",
      metadata: {
        marketingTool: {
          toolSlug: "ai-image-upscaler",
          promptSlug: "upscale-product-photo",
        },
      },
      payload: {
        imageData: "data:image/png;base64,abc123",
        upscaleFactor: "x4",
      },
    });

    const backgroundRemovePayload = generationTaskRequestPayloadSchema.parse({
      operation: "bg_remove",
      metadata: {
        marketingTool: {
          toolSlug: "ai-background-remover",
        },
      },
      payload: {
        imageData: "data:image/png;base64,abc123",
      },
    });

    expect(backgroundRemovePayload).toMatchObject({
      operation: "bg_remove",
      metadata: {
        marketingTool: {
          toolSlug: "ai-background-remover",
        },
      },
      payload: {
        imageData: "data:image/png;base64,abc123",
      },
    });
  });

  it("accepts moodboard generation metadata snapshots", () => {
    const payload = generationTaskRequestPayloadSchema.parse({
      operation: "generate",
      metadata: {
        moodboard: {
          id: "00000000-0000-0000-0000-000000000030",
          name: "Soft editorial glass",
          styleSummary: "Soft daylight, reflective glass, restrained palette.",
          sourceReferenceImages: [
            "https://img.berryon.art/assets/source-a.png",
            "https://img.berryon.art/assets/source-b.png",
          ],
          appliedReferenceImages: ["https://img.berryon.art/assets/source-a.png"],
          truncated: true,
        },
      },
      payload: {
        prompt: "A fragrance bottle on a stone plinth",
        model: "nano-banana-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
      },
    });

    expect(payload).toMatchObject({
      operation: "generate",
      metadata: {
        moodboard: {
          name: "Soft editorial glass",
          truncated: true,
          appliedReferenceImages: ["https://img.berryon.art/assets/source-a.png"],
        },
      },
    });
  });

  it("accepts tagged video payloads with moodboard metadata snapshots", () => {
    const payload = generationTaskRequestPayloadSchema.parse({
      operation: "video_generate",
      metadata: {
        moodboard: {
          id: "00000000-0000-0000-0000-000000000031",
          name: "Warm motion",
          styleSummary: "Handheld warm light and soft grain.",
          sourceReferenceImages: ["https://img.berryon.art/assets/video-source.png"],
          appliedReferenceImages: ["https://img.berryon.art/assets/video-source.png"],
          truncated: false,
        },
      },
      payload: {
        projectId: "00000000-0000-0000-0000-000000000100",
        prompt: "Slow camera push-in",
        model: "happy-horse",
        aspectRatio: "16:9",
        duration: 5,
      },
    });

    expect(payload).toMatchObject({
      operation: "video_generate",
      metadata: {
        moodboard: {
          name: "Warm motion",
          truncated: false,
        },
      },
      payload: {
        prompt: "Slow camera push-in",
      },
    });
  });

  it("normalizes legacy video referenceImage payloads to referenceImages", () => {
    const payload = generationTaskRequestPayloadSchema.parse({
      projectId: "00000000-0000-0000-0000-000000000100",
      prompt: "Animate the reference",
      model: "kling-v3-pro",
      aspectRatio: "16:9",
      duration: 5,
      referenceImage: "https://example.com/reference.png",
    });

    expect(payload).toMatchObject({
      referenceImages: ["https://example.com/reference.png"],
    });
    expect(payload).not.toHaveProperty("referenceImage");
  });

  it("rejects non-object payloads at the database layer", async () => {
    const testUser = await createTestUser({ credits: 100 });
    const testProject = await createTestProject(testUser.id);

    await expect(
      db.insert(generationTasks).values({
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "queued",
        priority: 0,
        requestPayload: ["not-an-object"] as unknown as Record<string, unknown>,
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReserved: 50,
        creditsReservationStatus: "pending",
        attemptCount: 0,
      }),
    ).rejects.toThrow();
  });

  it("exposes queue metadata to the web app", () => {
    const summary = generationTaskSummarySchema.parse({
      id: "00000000-0000-0000-0000-000000000010",
      projectId: "00000000-0000-0000-0000-000000000011",
      userId: "test-user-id",
      type: "image_generate",
      status: "queued",
      priority: 10,
      requestPayload: { prompt: "cat", aspectRatio: "1:1" },
      provider: "fal",
      providerModel: "nano-banana-2",
      providerTaskId: "provider-task-1",
      providerRequestId: "fal-request-1",
      creditsReserved: 50,
      creditsReservationStatus: "reserved",
      errorCode: null,
      errorMessage: null,
      attemptCount: 0,
      queuePosition: 2,
      etaSeconds: 45,
      results: null,
      startedAt: null,
      finishedAt: null,
      heartbeatAt: null,
      createdAt: "2026-03-22T00:00:00.000Z",
      updatedAt: "2026-03-22T00:00:00.000Z",
    });

    expect(summary.queuePosition).toBe(2);
    expect(summary.etaSeconds).toBe(45);
    expect(summary.creditsReserved).toBe(50);
    expect(summary.results).toBeNull();
  });

  it("allows projectless marketing tool tasks in shared summaries", () => {
    const summary = generationTaskSummarySchema.parse({
      id: "00000000-0000-0000-0000-000000000020",
      projectId: null,
      userId: "test-user-id",
      type: "image_generate",
      source: "marketing_tool",
      status: "queued",
      priority: 10,
      requestPayload: {
        operation: "generate",
        metadata: {
          marketingTool: {
            toolSlug: "gpt-image-2",
            promptSlug: "comparison-infographic",
          },
        },
        payload: {
          prompt: "Create a launch infographic",
          model: "gpt-image-2",
          aspectRatio: "4:5",
          imageSize: "1K",
          numberOfImages: 1,
        },
      },
      provider: "fal",
      providerModel: "gpt-image-2",
      providerTaskId: null,
      providerRequestId: null,
      creditsReserved: 50,
      creditsReservationStatus: "reserved",
      errorCode: null,
      errorMessage: null,
      attemptCount: 0,
      queuePosition: 2,
      etaSeconds: 45,
      results: null,
      startedAt: null,
      finishedAt: null,
      heartbeatAt: null,
      createdAt: "2026-03-22T00:00:00.000Z",
      updatedAt: "2026-03-22T00:00:00.000Z",
    });

    expect(summary.projectId).toBeNull();
    expect(summary.source).toBe("marketing_tool");
    expect(summary.requestPayload).toMatchObject({
      metadata: {
        marketingTool: {
          toolSlug: "gpt-image-2",
          promptSlug: "comparison-infographic",
        },
      },
    });
  });

  it("keeps the database table insert shape aligned with the shared contract", () => {
    type GenerationTaskInsert = typeof generationTasks.$inferInsert;
    type GenerationTaskSelect = typeof generationTasks.$inferSelect;

    expectTypeOf<GenerationTaskInsert["errorCode"]>().toEqualTypeOf<string | null | undefined>();
    expectTypeOf<GenerationTaskInsert["errorMessage"]>().toEqualTypeOf<string | null | undefined>();
    expectTypeOf<GenerationTaskInsert["attemptCount"]>().toEqualTypeOf<number | undefined>();

    expectTypeOf<GenerationTaskSelect>().toMatchTypeOf<{
      id: string;
      projectId: string | null;
      userId: string;
      type: "image_generate" | "video_generate" | "video_edit";
      status: "awaiting_submission" | "queued" | "running" | "succeeded" | "failed" | "cancelled";
      priority: number;
      requestPayload: Record<string, unknown>;
      provider: string;
      providerModel: string;
      creditsReserved: number;
      creditsReservationStatus: "pending" | "reserved" | "consumed" | "refunded" | "failed";
      providerTaskId: string | null;
      providerRequestId: string | null;
      errorCode: string | null;
      errorMessage: string | null;
      attemptCount: number;
      startedAt: Date | null;
      finishedAt: Date | null;
      heartbeatAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
    }>();
  });
});
