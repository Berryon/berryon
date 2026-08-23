import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import { aiImages, generationTasks } from "../db/schema";
import { MockAIService, MockR2Service } from "../test/mocks";
import { createTestProject, createTestUser } from "../test/setup";
import { createFalTaskRunner } from "./fal-task-runner";

describe("fal-task-runner upscale", () => {
  it("persists the actual output dimensions", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450 });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();
    const requestPayload = {
      operation: "upscale" as const,
      payload: {
        projectId: project.id,
        imageData: "https://img.berryon.art/source.png",
        upscaleFactor: "x2" as const,
      },
    };
    const outputImage = await sharp({
      create: {
        width: 6,
        height: 4,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      status: "running",
      priority: 0,
      requestPayload,
      provider: "fal",
      providerModel: "fal-ai/seedvr/upscale/image",
      creditsReserved: 5,
      creditsReservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    const aiService = new MockAIService();
    vi.spyOn(aiService, "upscaleImage").mockResolvedValue({
      imageData: outputImage,
      mimeType: "image/png",
      durationMs: 2000,
    });
    const runner = createFalTaskRunner({
      aiService,
      r2Service: new MockR2Service(),
      providerConcurrency: { fal: 1, apimart: 1 },
    });

    await expect(
      runner({
        id: taskId,
        projectId: project.id,
        userId: account.id,
        status: "running",
        type: "image_generate",
        provider: "fal",
        providerModel: "fal-ai/seedvr/upscale/image",
        providerTaskId: null,
        creditsReserved: 5,
        requestPayload,
        attemptCount: 1,
      }),
    ).resolves.toEqual({ status: "succeeded" });

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask?.results?.[0]).toMatchObject({ width: 6, height: 4 });

    const mediaId = storedTask?.results?.[0]?.mediaId;
    expect(mediaId).toBeTruthy();
    const storedImage = await db.query.aiImages.findFirst({
      where: eq(aiImages.id, mediaId!),
    });
    expect(storedImage).toMatchObject({ width: 6, height: 4 });
  });

  it("finalizes provider errors as failed tasks that no longer count as active", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450 });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();
    const requestPayload = {
      operation: "upscale" as const,
      payload: {
        projectId: project.id,
        imageData: "https://img.berryon.art/source.png",
        upscaleFactor: "x2" as const,
      },
    };

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      status: "running",
      priority: 0,
      requestPayload,
      provider: "fal",
      providerModel: "fal-ai/seedvr/upscale/image",
      creditsReserved: 5,
      creditsReservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    const aiService = new MockAIService();
    aiService.setFailure(true, "Internal Server Error");
    const runner = createFalTaskRunner({
      aiService,
      r2Service: new MockR2Service(),
      providerConcurrency: { fal: 1, apimart: 1 },
    });

    await expect(
      runner({
        id: taskId,
        projectId: project.id,
        userId: account.id,
        status: "running",
        type: "image_generate",
        provider: "fal",
        providerModel: "fal-ai/seedvr/upscale/image",
        providerTaskId: null,
        creditsReserved: 5,
        requestPayload,
        attemptCount: 1,
      }),
    ).resolves.toEqual({
      status: "failed",
      errorCode: "PROVIDER_EXECUTION_FAILED",
      errorMessage: "Internal Server Error",
    });

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask).toMatchObject({
      status: "failed",
      errorCode: "PROVIDER_EXECUTION_FAILED",
      errorMessage: "Internal Server Error",
    });
    expect(storedTask?.finishedAt).not.toBeNull();

    const activeTasks = await db
      .select({ id: generationTasks.id })
      .from(generationTasks)
      .where(
        and(
          eq(generationTasks.userId, account.id),
          inArray(generationTasks.status, ["queued", "running"]),
        ),
      );
    expect(activeTasks).toHaveLength(0);
  });
});
