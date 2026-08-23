import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../db";
import { generationTasks } from "../../db/schema";
import { browseGenerationTasks } from "../../lib/generation-task-service";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

describe("generation task history browsing", () => {
  beforeEach(async () => {
    await cleanupDatabase();
  });

  it("pages direct UI generations by creation time and excludes Agent and edit tasks", async () => {
    const db = getDb();
    const user = await createTestUser({ credits: 1000 });
    const project = await createTestProject(user.id);
    const imageId = randomUUID();
    const videoId = randomUUID();
    const base = {
      projectId: project.id,
      userId: user.id,
      status: "succeeded" as const,
      priority: 0,
      provider: "fal",
      creditsReserved: 1,
      creditsReservationStatus: "consumed" as const,
      attemptCount: 1,
    };

    await db.insert(generationTasks).values([
      {
        ...base,
        id: imageId,
        type: "image_generate",
        source: "ui",
        requestPayload: { prompt: "old image", model: "nano-banana-2" },
        providerModel: "nano-banana-2",
        createdAt: new Date("2026-08-20T00:00:00.000Z"),
        updatedAt: new Date("2026-08-23T00:00:00.000Z"),
      },
      {
        ...base,
        id: videoId,
        type: "video_generate",
        source: "ui",
        requestPayload: { prompt: "new video", model: "veo-3.1-fast-generate-preview" },
        providerModel: "veo-3.1-fast-generate-preview",
        createdAt: new Date("2026-08-21T00:00:00.000Z"),
        updatedAt: new Date("2026-08-21T00:00:00.000Z"),
      },
      {
        ...base,
        id: randomUUID(),
        type: "image_generate",
        source: "agent",
        requestPayload: { prompt: "Agent image", model: "nano-banana-2" },
        providerModel: "nano-banana-2",
      },
      {
        ...base,
        id: randomUUID(),
        type: "image_generate",
        source: "ui",
        requestPayload: {
          operation: "upscale",
          payload: { imageData: "image", upscaleFactor: "2x" },
        },
        providerModel: "seedvr-upscale",
      },
    ]);

    const first = await browseGenerationTasks({
      userId: user.id,
      projectId: project.id,
      size: 1,
      cursor: null,
      orderBy: "createdAt",
      directGenerationsOnly: true,
    });
    expect(first.tasks.map((task) => task.id)).toEqual([videoId]);
    expect(first.nextCursor).not.toBeNull();

    const second = await browseGenerationTasks({
      userId: user.id,
      projectId: project.id,
      size: 1,
      cursor: first.nextCursor,
      orderBy: "createdAt",
      directGenerationsOnly: true,
    });
    expect(second.tasks.map((task) => task.id)).toEqual([imageId]);
    expect(second.nextCursor).toBeNull();
  });
});
