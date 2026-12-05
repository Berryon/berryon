import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "../db";
import { generationTasks } from "../db/schema";
import { MockAIService, MockR2Service } from "../test/mocks";
import { createTestProject, createTestUser } from "../test/setup";
import { createFalTaskRunner } from "./fal-task-runner";

describe("fal-task-runner expand", () => {
  it("dispatches expand image tasks with the recorded expand model", async () => {
    const db = getDb();
    const account = await createTestUser({ credits: 450 });
    const project = await createTestProject(account.id);
    const taskId = randomUUID();
    const aiService = new MockAIService();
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
      providerModel: "fal-ai/flux-2-pro/outpaint",
      creditsReserved: 4,
      creditsReservationStatus: "reserved",
      attemptCount: 1,
      startedAt: new Date("2026-03-22T00:00:00.000Z"),
      heartbeatAt: new Date("2026-03-22T00:00:00.000Z"),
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
        providerModel: "fal-ai/flux-2-pro/outpaint",
        providerTaskId: null,
        creditsReserved: 4,
        requestPayload,
        attemptCount: 1,
      }),
    ).resolves.toEqual({ status: "succeeded" });

    expect(aiService.getExpandCalls()).toEqual([
      {
        ...requestPayload.payload,
        providerModel: "fal-ai/flux-2-pro/outpaint",
      },
    ]);
    const storedTask = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, taskId),
    });
    expect(storedTask?.status).toBe("succeeded");
    expect(storedTask?.results?.[0]?.width).toBe(1365);
  });
});
