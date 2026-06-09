import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "../db";
import { generationTasks } from "../db/schema";
import { MockGeminiAIService, MockR2Service } from "../test/mocks";
import { createTestProject, createTestUser } from "../test/setup";
import { createFalTaskRunner } from "./fal-task-runner";

describe("fal-task-runner expand", () => {
  it("dispatches expand image tasks to the expand provider method", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450 });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();
    const aiService = new MockGeminiAIService();
    const requestPayload = {
      operation: "expand",
      payload: {
        projectId: project.id,
        imageData: "https://example.com/source.png",
        sourceWidth: 1024,
        sourceHeight: 768,
        targetWidth: 1365,
        targetHeight: 768,
        offsetX: 170,
        offsetY: 0,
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
      providerModel: "fal-ai/nano-banana-2/edit",
      creditsReserved: 12,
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
        providerModel: "fal-ai/nano-banana-2/edit",
        providerTaskId: null,
        creditsReserved: 12,
        requestPayload,
        attemptCount: 1,
      }),
    ).resolves.toEqual({ status: "completed" });

    expect(aiService.getExpandCalls()).toEqual([requestPayload.payload]);
    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask?.status).toBe("succeeded");
    expect(storedTask?.results?.[0]?.width).toBe(1365);
  });
});
