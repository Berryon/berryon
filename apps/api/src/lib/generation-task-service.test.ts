import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "../db";
import { aiImages, aiUsageHistory, creditRecords, generationTasks, user } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";
import {
  finalizeGenerationTaskFailure,
  finalizeGenerationTaskSuccess,
} from "./generation-task-finalization";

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
