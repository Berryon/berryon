// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("./media-resource-access", async (original) => ({
  ...(await original<typeof import("./media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import {
  aiImages,
  aiUsageHistory,
  creditRecords,
  generationTasks,
  securityEvents,
  user,
} from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";
import {
  finalizeGenerationTaskFailure,
  finalizeGenerationTaskSuccess,
} from "./generation-task-finalization";
import {
  type GenerationTaskSubmissionError,
  retryGenerationTasks,
  submitGenerationTask,
} from "./generation-task-service";

function createTaskAiService(configuredProviders: { fal: boolean; apimart: boolean }) {
  return {
    canExecuteModel(modelId: string) {
      if (modelId === "seedream-4.5") {
        return configuredProviders.fal;
      }
      if (modelId === "seedream-5-lite") {
        return configuredProviders.apimart;
      }
      return configuredProviders.fal;
    },
    canExecuteProvider(provider: "fal" | "apimart") {
      if (provider === "fal") return configuredProviders.fal;
      if (provider === "apimart") return configuredProviders.apimart;
      return false;
    },
  };
}

describe("generation-task-service submission", () => {
  const TODAY_LOCAL = new Date().toISOString().slice(0, 10);
  const CURRENT_MONTH_START = `${TODAY_LOCAL.slice(0, 7)}-01`;

  it("rejects Seedream 4.5 text-only multi-image tasks when fal.ai is unavailable", async () => {
    const db = getDb();
    const account = await createTestUser({
      credits: 450,
      dailyGrantedAt: TODAY_LOCAL,
    });

    await expect(
      submitGenerationTask({
        type: "image_generate",
        userId: account.id,
        projectId: null,
        aiService: createTaskAiService({ fal: false, apimart: true }),
        request: {
          prompt: "Two product angles",
          model: "seedream-4.5",
          aspectRatio: "1:1",
          imageSize: "2K",
          numberOfImages: 2,
        },
      }),
    ).rejects.toMatchObject({
      status: 503,
      code: "MODEL_PROVIDER_UNAVAILABLE",
    } satisfies Partial<GenerationTaskSubmissionError>);

    const storedTasks = await db.select().from(generationTasks);
    expect(storedTasks).toHaveLength(0);
  });

  it("stores fal provider for Seedream 4.5 text-only multi-image tasks when fal.ai is available", async () => {
    const db = getDb();
    const account = await createTestUser({
      credits: 450,
      dailyGrantedAt: TODAY_LOCAL,
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionGrantedAt: CURRENT_MONTH_START,
    });

    const task = await submitGenerationTask({
      type: "image_generate",
      userId: account.id,
      projectId: null,
      aiService: createTaskAiService({ fal: true, apimart: false }),
      request: {
        prompt: "Two product angles",
        model: "seedream-4.5",
        aspectRatio: "1:1",
        imageSize: "2K",
        numberOfImages: 2,
      },
    });

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, task.id),
    });
    const [audit] = await db
      .select()
      .from(securityEvents)
      .where(eq(securityEvents.taskId, task.id));
    expect(audit).toMatchObject({
      event: "generation_admitted",
      outcome: "allowed",
      userId: account.id,
    });
    expect(storedTask?.provider).toBe("fal");
    expect(storedTask?.providerModel).toBe("seedream-4.5");

    const [creditRecord] = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.type, "generation"));
    expect(creditRecord?.metadata).toMatchObject({
      provider: "fal",
      providerModel: "seedream-4.5",
    });
  });

  it("stores fal provider for Seedream 4.5 reference-image multi-image tasks", async () => {
    const db = getDb();
    const account = await createTestUser({
      credits: 450,
      dailyGrantedAt: TODAY_LOCAL,
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionGrantedAt: CURRENT_MONTH_START,
    });

    const task = await submitGenerationTask({
      type: "image_generate",
      userId: account.id,
      projectId: null,
      aiService: createTaskAiService({ fal: true, apimart: false }),
      request: {
        prompt: "Two product variations",
        model: "seedream-4.5",
        aspectRatio: "1:1",
        imageSize: "2K",
        numberOfImages: 2,
        referenceImages: ["https://img.berryon.art/fixture.png"],
      },
    });

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, task.id),
    });
    expect(storedTask?.provider).toBe("fal");
    expect(storedTask?.providerModel).toBe("seedream-4.5");
  });
});

describe("generation-task-service retry", () => {
  const TODAY_LOCAL = new Date().toISOString().slice(0, 10);
  const CURRENT_MONTH_START = `${TODAY_LOCAL.slice(0, 7)}-01`;

  it("retries a cancelled Seedream 4.5 text-only multi-image task with fal routing", async () => {
    const db = getDb();
    const account = await createTestUser({
      credits: 450,
      dailyGrantedAt: TODAY_LOCAL,
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionGrantedAt: CURRENT_MONTH_START,
    });
    const originalTaskId = randomUUID();

    await db.insert(generationTasks).values({
      id: originalTaskId,
      projectId: null,
      userId: account.id,
      type: "image_generate",
      status: "cancelled",
      priority: 0,
      requestPayload: {
        operation: "generate",
        payload: {
          prompt: "Two product angles",
          model: "seedream-4.5",
          aspectRatio: "1:1",
          imageSize: "2K",
          numberOfImages: 2,
        },
      },
      provider: "apimart",
      providerModel: "seedream-4.5",
      creditsReserved: 200,
      creditsReservationStatus: "refunded",
      attemptCount: 1,
      errorCode: "PROVIDER_EXECUTION_FAILED",
      errorMessage: "previous provider failed",
    });

    const [retriedTask] = await retryGenerationTasks({
      userId: account.id,
      taskIds: [originalTaskId],
      aiService: createTaskAiService({ fal: true, apimart: false }),
    });

    expect(retriedTask?.provider).toBe("fal");
    expect(retriedTask?.providerModel).toBe("seedream-4.5");

    const [creditRecord] = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.type, "generation"));
    expect(creditRecord?.metadata).toMatchObject({
      provider: "fal",
      providerModel: "seedream-4.5",
    });
  });

  it("rejects retrying Seedream 4.5 text-only multi-image tasks when fal.ai is unavailable", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450, dailyGrantedAt: TODAY_LOCAL });
    const originalTaskId = randomUUID();

    await db.insert(generationTasks).values({
      id: originalTaskId,
      projectId: null,
      userId: account.id,
      type: "image_generate",
      status: "failed",
      priority: 0,
      requestPayload: {
        operation: "generate",
        payload: {
          prompt: "Two product angles",
          model: "seedream-4.5",
          aspectRatio: "1:1",
          imageSize: "2K",
          numberOfImages: 2,
        },
      },
      provider: "apimart",
      providerModel: "seedream-4.5",
      creditsReserved: 200,
      creditsReservationStatus: "refunded",
      attemptCount: 1,
      errorCode: "PROVIDER_EXECUTION_FAILED",
      errorMessage: "previous provider failed",
    });

    await expect(
      retryGenerationTasks({
        userId: account.id,
        taskIds: [originalTaskId],
        aiService: createTaskAiService({ fal: false, apimart: true }),
      }),
    ).rejects.toMatchObject({
      status: 503,
      code: "MODEL_PROVIDER_UNAVAILABLE",
    } satisfies Partial<GenerationTaskSubmissionError>);

    const storedTasks = await db.select().from(generationTasks);
    expect(storedTasks).toHaveLength(1);
  });
});

describe("generation-task-service finalization", () => {
  const TODAY_LOCAL = new Date().toISOString().slice(0, 10);

  it("marks a running image task succeeded, links the first result, and consumes the reservation", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450, dailyGrantedAt: TODAY_LOCAL });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      status: "running",
      priority: 0,
      requestPayload: {
        projectId: project.id,
        prompt: "ship it",
        model: "nano-banana-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 2,
      },
      provider: "fal",
      providerModel: "nano-banana-2",
      creditsReserved: 50,
      creditsReservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    const result = await finalizeGenerationTaskSuccess(
      {
        id: taskId,
        projectId: project.id,
        userId: account.id,
        status: "running",
        type: "image_generate",
        provider: "fal",
        providerModel: "nano-banana-2",
        providerTaskId: null,
        creditsReserved: 50,
        requestPayload: {
          projectId: project.id,
          prompt: "ship it",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 2,
        },
        attemptCount: 1,
      },
      {
        durationMs: 1_234,
        images: [
          {
            r2Key: "projects/test/image-1.png",
            r2Url: "https://img.berryon.art/projects/test/image-1.png",
            width: 1024,
            height: 1024,
            fileSize: 123,
            mimeType: "image/png",
          },
          {
            r2Key: "projects/test/image-2.png",
            r2Url: "https://img.berryon.art/projects/test/image-2.png",
            width: 1024,
            height: 1024,
            fileSize: 456,
            mimeType: "image/png",
          },
        ],
      },
    );

    expect(result.task.results).toBeTruthy();
    expect(result.task.results).toHaveLength(2);
    expect(result.task.results![0].mediaType).toBe("image");
    expect(result.task.results![1].mediaType).toBe("image");

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask?.status).toBe("succeeded");
    expect(storedTask?.creditsReservationStatus).toBe("consumed");

    // Verify results contain all result image IDs and URLs
    expect(storedTask?.results).toHaveLength(2);
    expect(storedTask?.results?.[0].mediaId).toBe(result.task.results![0].mediaId);
    expect(storedTask?.results?.[0]).toMatchObject({ width: 1024, height: 1024 });
    expect(storedTask?.results?.map((r) => r.url)).toEqual([
      "https://img.berryon.art/projects/test/image-1.png",
      "https://img.berryon.art/projects/test/image-2.png",
    ]);

    const storedImages = await db.select().from(aiImages).where(eq(aiImages.projectId, project.id));
    expect(storedImages).toHaveLength(2);
    expect(storedImages[0]?.prompt).toBe("ship it");
    expect(storedImages[0]?.creditsUsed).toBe(25);
    expect(storedImages[1]?.creditsUsed).toBe(25);

    const usage = await db.select().from(aiUsageHistory);
    expect(usage).toHaveLength(1);
    expect(usage[0]?.success).toBe(true);
    expect(usage[0]?.creditsCharged).toBe(50);
  });

  it("writes reserved credits into completed video assets on success", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450, dailyGrantedAt: TODAY_LOCAL });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "video_generate",
      status: "running",
      priority: 0,
      requestPayload: {
        projectId: project.id,
        prompt: "ship video",
        model: "kling-v3-pro",
        aspectRatio: "16:9",
        duration: 8,
      },
      provider: "fal",
      providerModel: "kling-v3-pro",
      creditsReserved: 300,
      creditsFromPermanent: 300,
      creditsReservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    await finalizeGenerationTaskSuccess(
      {
        id: taskId,
        projectId: project.id,
        userId: account.id,
        status: "running",
        type: "video_generate",
        provider: "fal",
        providerModel: "kling-v3-pro",
        providerTaskId: null,
        creditsReserved: 300,
        requestPayload: {
          projectId: project.id,
          prompt: "ship video",
          model: "kling-v3-pro",
          aspectRatio: "16:9",
          duration: 8,
        },
        attemptCount: 1,
      },
      {
        durationMs: 2_345,
        video: {
          r2Key: "projects/test/video-1.mp4",
          r2Url: "https://img.berryon.art/projects/test/video-1.mp4",
          width: 1280,
          height: 720,
          fileSize: 999,
          mimeType: "video/mp4",
          duration: 8,
          resolution: null,
        },
      },
    );

    const storedVideos = await db.select().from(aiImages).where(eq(aiImages.projectId, project.id));
    expect(storedVideos).toHaveLength(1);
    expect(storedVideos[0]?.creditsUsed).toBe(300);

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask?.results?.[0]).toMatchObject({ width: 1280, height: 720 });
  });

  it("marks a running task failed and refunds reserved credits exactly once", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450, dailyGrantedAt: TODAY_LOCAL });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "video_generate",
      status: "running",
      priority: 0,
      requestPayload: {
        projectId: project.id,
        prompt: "broken",
        model: "kling-v3-pro",
        aspectRatio: "16:9",
        duration: 8,
      },
      provider: "fal",
      providerModel: "kling-v3-pro",
      creditsReserved: 300,
      creditsFromPermanent: 300,
      creditsReservationStatus: "reserved",
      attemptCount: 2,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    await finalizeGenerationTaskFailure(
      {
        id: taskId,
        projectId: project.id,
        userId: account.id,
        type: "video_generate",
        provider: "fal",
        providerModel: "kling-v3-pro",
        attemptCount: 2,
      },
      {
        errorCode: "PROVIDER_EXECUTION_FAILED",
        errorMessage: "provider exploded",
        durationMs: 999,
      },
    );

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask?.status).toBe("failed");
    expect(storedTask?.creditsReservationStatus).toBe("refunded");

    const [storedUser] = await db.select().from(user).where(eq(user.id, account.id));
    expect(storedUser?.credits).toBe(750);

    const credits = await db.select().from(creditRecords);
    expect(credits).toHaveLength(1);
    expect(credits[0]?.amount).toBe(300);

    const usage = await db.select().from(aiUsageHistory);
    expect(usage).toHaveLength(1);
    expect(usage[0]?.success).toBe(false);
    expect(usage[0]?.errorCode).toBe("PROVIDER_EXECUTION_FAILED");
  });
});
