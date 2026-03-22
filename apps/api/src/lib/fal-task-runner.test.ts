import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "../db";
import { generationTasks } from "../db/schema";
import { MockGeminiAIService, MockR2Service } from "../test/mocks";
import { createTestProject, createTestUser } from "../test/setup";
import { createFalTaskRunner } from "./fal-task-runner";

describe("fal-task-runner", () => {
  it("finalizes successful image generation through the shared services", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450 });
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
        prompt: "hello",
        model: "nano-banana-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
      },
      provider: "fal",
      providerModel: "nano-banana-2",
      creditsReserved: 50,
      creditsReservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    const runner = createFalTaskRunner({
      aiService: new MockGeminiAIService(),
      r2Service: new MockR2Service(),
      providerConcurrency: 1,
    });

    await expect(
      runner({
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
          prompt: "hello",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
        attemptCount: 1,
      }),
    ).resolves.toEqual({ status: "completed" });

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask?.status).toBe("succeeded");
    expect(storedTask?.creditsReservationStatus).toBe("consumed");
  });

  it("surfaces retryable provider failures without finalizing the task", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450 });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();
    const aiService = new MockGeminiAIService();
    aiService.setFailure(true, "429 rate limit");

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      status: "running",
      priority: 0,
      requestPayload: {
        projectId: project.id,
        prompt: "retry me",
        model: "nano-banana-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
      },
      provider: "fal",
      providerModel: "nano-banana-2",
      creditsReserved: 50,
      creditsReservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    const runner = createFalTaskRunner({
      aiService,
      r2Service: new MockR2Service(),
      providerConcurrency: 1,
    });

    await expect(
      runner({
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
          prompt: "retry me",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
        attemptCount: 1,
      }),
    ).resolves.toEqual({
      status: "retryable",
      errorCode: "PROVIDER_RETRYABLE",
      errorMessage: "429 rate limit",
    });

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask?.status).toBe("running");
    expect(storedTask?.creditsReservationStatus).toBe("reserved");
  });

  it("cleans up uploaded assets when success finalization loses the task claim", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450 });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();
    const r2Service = new MockR2Service();

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      status: "running",
      priority: 0,
      requestPayload: {
        projectId: project.id,
        prompt: "persist me",
        model: "nano-banana-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
      },
      provider: "fal",
      providerModel: "nano-banana-2",
      creditsReserved: 50,
      creditsReservationStatus: "reserved",
      attemptCount: 2,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
    });

    const runner = createFalTaskRunner({
      aiService: new MockGeminiAIService(),
      r2Service,
      providerConcurrency: 1,
    });

    await expect(
      runner({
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
          prompt: "persist me",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
        attemptCount: 1,
      }),
    ).rejects.toThrow("claim was lost");

    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask?.status).toBe("running");
    expect(storedTask?.creditsReservationStatus).toBe("reserved");
    expect(r2Service.getDeleteCalls()).toHaveLength(1);
  });
});
