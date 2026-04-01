import {
  browseGenerationTasksSchema,
  cancelGenerationTasksSchema,
  generationTaskRequestPayloadSchema,
  generationTaskStatusSchema,
  generationTaskSummarySchema,
  generationTaskTypeSchema,
  retryGenerationTasksSchema,
  statusGenerationTasksSchema,
  submitGenerationTaskSchema,
} from "@repo/shared";
import { describe, expect, expectTypeOf, it } from "vitest";
import { db } from "../db";
import { aiImages } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";
import { generationTasks } from "./schema";

describe("generation task schema contract", () => {
  it("supports the expected task lifecycle statuses and request payloads", () => {
    expect(generationTaskStatusSchema.options).toEqual([
      "queued",
      "running",
      "succeeded",
      "failed",
      "cancelled",
    ]);
    expect(generationTaskTypeSchema.options).toEqual(["image_generate", "video_generate"]);

    expect(
      browseGenerationTasksSchema.parse({
        projectId: "00000000-0000-0000-0000-000000000000",
      }),
    ).toEqual({
      projectId: "00000000-0000-0000-0000-000000000000",
      size: 20,
      cursor: null,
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
      requestPayload: { prompt: "cat", aspectRatio: "1:1" },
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

  it("rejects impossible result ids at the database layer", async () => {
    const testUser = await createTestUser({ credits: 100 });
    const testProject = await createTestProject(testUser.id);
    const [image] = await db
      .insert(aiImages)
      .values({
        projectId: testProject.id,
        userId: testUser.id,
        source: "ai",
        mediaType: "image",
        r2Key: "generation-task-schema-test-image",
        r2Url: "https://example.com/image.png",
        width: 1024,
        height: 1024,
        fileSize: 1,
        mimeType: "image/png",
        status: "completed",
      })
      .returning({ id: aiImages.id });

    await expect(
      db.insert(generationTasks).values({
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "succeeded",
        priority: 0,
        requestPayload: { prompt: "cat" },
        provider: "fal",
        providerModel: "nano-banana-2",
        creditsReserved: 50,
        creditsReservationStatus: "consumed",
        errorCode: null,
        errorMessage: null,
        attemptCount: 1,
        resultImageId: null,
        resultVideoId: image.id,
      }),
    ).rejects.toThrow();
  });

  it("rejects impossible result id combinations", () => {
    expect(
      generationTaskSummarySchema.safeParse({
        id: "00000000-0000-0000-0000-000000000010",
        projectId: "00000000-0000-0000-0000-000000000011",
        userId: "test-user-id",
        type: "image_generate",
        status: "succeeded",
        priority: 0,
        requestPayload: { prompt: "cat" },
        provider: "fal",
        providerModel: "nano-banana-2",
        providerTaskId: null,
        creditsReserved: 50,
        creditsReservationStatus: "consumed",
        errorCode: null,
        errorMessage: null,
        attemptCount: 1,
        queuePosition: null,
        etaSeconds: null,
        resultImageId: null,
        resultImageIds: null,
        resultVideoId: "00000000-0000-0000-0000-000000000012",
        resultUrl: null,
        resultUrls: null,
        startedAt: null,
        finishedAt: "2026-03-22T00:00:00.000Z",
        heartbeatAt: null,
        createdAt: "2026-03-22T00:00:00.000Z",
        updatedAt: "2026-03-22T00:00:00.000Z",
      }).success,
    ).toBe(false);

    expect(
      generationTaskSummarySchema.safeParse({
        id: "00000000-0000-0000-0000-000000000013",
        projectId: "00000000-0000-0000-0000-000000000014",
        userId: "test-user-id",
        type: "video_generate",
        status: "succeeded",
        priority: 0,
        requestPayload: { prompt: "cat" },
        provider: "fal",
        providerModel: "veo-3.1-fast-generate-preview",
        providerTaskId: null,
        creditsReserved: 50,
        creditsReservationStatus: "consumed",
        errorCode: null,
        errorMessage: null,
        attemptCount: 1,
        queuePosition: null,
        etaSeconds: null,
        resultImageId: "00000000-0000-0000-0000-000000000015",
        resultImageIds: null,
        resultVideoId: null,
        resultUrl: null,
        resultUrls: null,
        startedAt: null,
        finishedAt: "2026-03-22T00:00:00.000Z",
        heartbeatAt: null,
        createdAt: "2026-03-22T00:00:00.000Z",
        updatedAt: "2026-03-22T00:00:00.000Z",
      }).success,
    ).toBe(false);

    expect(
      generationTaskSummarySchema.safeParse({
        id: "00000000-0000-0000-0000-000000000016",
        projectId: "00000000-0000-0000-0000-000000000017",
        userId: "test-user-id",
        type: "image_generate",
        status: "succeeded",
        priority: 0,
        requestPayload: { prompt: "cat" },
        provider: "fal",
        providerModel: "nano-banana-2",
        providerTaskId: null,
        creditsReserved: 50,
        creditsReservationStatus: "consumed",
        errorCode: null,
        errorMessage: null,
        attemptCount: 1,
        queuePosition: null,
        etaSeconds: null,
        resultImageId: "00000000-0000-0000-0000-000000000018",
        resultImageIds: null,
        resultVideoId: "00000000-0000-0000-0000-000000000019",
        resultUrl: null,
        resultUrls: null,
        startedAt: null,
        finishedAt: "2026-03-22T00:00:00.000Z",
        heartbeatAt: null,
        createdAt: "2026-03-22T00:00:00.000Z",
        updatedAt: "2026-03-22T00:00:00.000Z",
      }).success,
    ).toBe(false);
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
      creditsReserved: 50,
      creditsReservationStatus: "reserved",
      errorCode: null,
      errorMessage: null,
      attemptCount: 0,
      queuePosition: 2,
      etaSeconds: 45,
      resultImageId: null,
      resultImageIds: null,
      resultVideoId: null,
      resultUrl: null,
      resultUrls: null,
      startedAt: null,
      finishedAt: null,
      heartbeatAt: null,
      createdAt: "2026-03-22T00:00:00.000Z",
      updatedAt: "2026-03-22T00:00:00.000Z",
    });

    expect(summary.queuePosition).toBe(2);
    expect(summary.etaSeconds).toBe(45);
    expect(summary.creditsReserved).toBe(50);
    expect(summary.resultImageId).toBeNull();
    expect(summary.resultVideoId).toBeNull();
  });

  it("keeps the database table insert shape aligned with the shared contract", () => {
    type GenerationTaskInsert = typeof generationTasks.$inferInsert;
    type GenerationTaskSelect = typeof generationTasks.$inferSelect;

    expectTypeOf<GenerationTaskInsert["errorCode"]>().toEqualTypeOf<string | null | undefined>();
    expectTypeOf<GenerationTaskInsert["errorMessage"]>().toEqualTypeOf<string | null | undefined>();
    expectTypeOf<GenerationTaskInsert["attemptCount"]>().toEqualTypeOf<number | undefined>();

    expectTypeOf<GenerationTaskSelect>().toMatchTypeOf<{
      id: string;
      projectId: string;
      userId: string;
      type: "image_generate" | "video_generate";
      status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
      priority: number;
      requestPayload: Record<string, unknown>;
      provider: string;
      providerModel: string;
      creditsReserved: number;
      creditsReservationStatus: "pending" | "reserved" | "consumed" | "refunded" | "failed";
      providerTaskId: string | null;
      errorCode: string | null;
      errorMessage: string | null;
      attemptCount: number;
      resultImageId: string | null;
      resultVideoId: string | null;
      startedAt: Date | null;
      finishedAt: Date | null;
      heartbeatAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
    }>();
  });
});
