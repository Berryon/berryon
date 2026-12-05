import { randomUUID } from "node:crypto";
import { quoteVideoCredits } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages, generationTasks } from "../../db/schema";
import { createFalTaskRunner } from "../../lib/fal-task-runner";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestUser } from "../../test/setup";

const auth = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => (auth.userId ? { user: { id: auth.userId } } : null)),
  isMockSessionEnabled: () => false,
}));

import marketingToolsRoute from ".";

describe("marketing video generation", () => {
  it("requires login and credits, validates input, replays safely, and persists a projectless video", async () => {
    const services = createMockServices();
    const app = new Hono()
      .use("*", servicesMiddleware(services))
      .route("/marketing-tools", marketingToolsRoute);
    const request = {
      prompt: "A potter wipes her forehead and smiles.",
      model: "seedance-2.5",
      duration: 5,
      aspectRatio: "16:9",
      resolution: "720p",
      generateAudio: false,
    };
    const idempotencyKey = randomUUID();
    const post = (path: string, body: unknown, key?: string) =>
      app.request(`/marketing-tools/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(key ? { "Idempotency-Key": key } : {}) },
        body: JSON.stringify(body),
      });
    auth.userId = null;
    expect((await post("video", request)).status).toBe(401);
    const poor = await createTestUser({
      credits: 0,
      dailyGrantedAt: new Date().toISOString().slice(0, 10),
    });
    auth.userId = poor.id;
    const denied = await post("video", request);
    expect(denied.status).toBe(402);
    expect(((await denied.json()) as { error: { code: string } }).error.code).toBe(
      "INSUFFICIENT_CREDITS",
    );
    const user = await createTestUser({
      credits: 1000,
      dailyGrantedAt: new Date().toISOString().slice(0, 10),
    });
    auth.userId = user.id;
    expect((await post("video", { ...request, duration: 31 })).status).toBe(400);
    expect((await post("video", { ...request, model: "seedance-2.0", duration: 30 })).status).toBe(
      400,
    );
    expect(
      (
        await post("video", {
          ...request,
          model: "seedance-2.0-fast",
          duration: 4,
          resolution: "480p",
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await post("video", {
          ...request,
          model: "seedance-2.0",
          duration: 4,
          referenceImages: [
            "https://example.com/reference-1.png",
            "https://example.com/reference-2.png",
            "https://example.com/reference-3.png",
          ],
        })
      ).status,
    ).toBe(400);
    const unownedReference = await post("video", {
      ...request,
      model: "seedance-2.0",
      duration: 4,
      aspectRatio: "9:16",
      resolution: "480p",
      referenceImages: ["https://example.com/reference-1.png"],
    });
    expect(unownedReference.status).toBe(400);
    expect(((await unownedReference.json()) as { error: { code: string } }).error.code).toBe(
      "GENERATION_INPUT_REUPLOAD_REQUIRED",
    );
    const submitted = await post("video", request, idempotencyKey);
    expect(submitted.status).toBe(201);
    const {
      data: { task },
    } = (await submitted.json()) as { data: { task: { id: string } } };
    const replay = await post("video", request, idempotencyKey);
    expect(((await replay.json()) as { data: { task: { id: string } } }).data.task.id).toBe(
      task.id,
    );
    const db = getDb();
    const [running] = await db
      .update(generationTasks)
      .set({ status: "running", attemptCount: 1, startedAt: new Date() })
      .where(eq(generationTasks.id, task.id))
      .returning();
    expect(running.projectId).toBeNull();
    expect(running.providerModel).toBe("seedance-2.5");
    expect(running.creditsReserved).toBe(
      quoteVideoCredits({ modelId: "seedance-2.5", duration: 5, resolution: "720p" }).finalCredits,
    );
    const runner = createFalTaskRunner({
      ...services,
      providerConcurrency: { fal: 1, apimart: 1 },
    });
    await expect(runner({ ...running, status: "running" })).resolves.toMatchObject({
      status: "succeeded",
    });
    const media = await db.query.aiImages.findFirst({ where: eq(aiImages.userId, user.id) });
    expect(media).toMatchObject({ projectId: null, mediaType: "video", model: "seedance-2.5" });
    expect(media?.r2Key).toMatch(
      new RegExp(`^users/${user.id}/videos/${task.id}-[a-f0-9-]+\\.mp4$`),
    );
    const stored = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, task.id),
    });
    expect(stored?.creditsReservationStatus).toBe("consumed");
    expect(stored?.requestPayload).toMatchObject({
      metadata: { marketingTool: { toolSlug: "model-generator" } },
      payload: expect.objectContaining({ generateAudio: false }),
    });
    expect((await post("video", { ...request, toolSlug: "Santa Cam" })).status).toBe(400);
    const attributed = await post("video", { ...request, toolSlug: "santa-caught-on-camera" });
    expect(attributed.status).toBe(201);
    const attributedTask = ((await attributed.json()) as { data: { task: { id: string } } }).data
      .task;
    const attributedStored = await db.query.generationTasks.findFirst({
      where: eq(generationTasks.id, attributedTask.id),
    });
    expect(attributedStored?.requestPayload).toMatchObject({
      metadata: { marketingTool: { toolSlug: "santa-caught-on-camera" } },
    });
    const attributedPayload = attributedStored?.requestPayload as
      | { payload?: Record<string, unknown> }
      | undefined;
    expect(attributedPayload?.payload).toBeDefined();
    expect(attributedPayload?.payload).not.toHaveProperty("toolSlug");
    auth.userId = poor.id;
    expect(
      (
        (await (await post("status", { taskIds: [task.id] })).json()) as {
          data: { tasks: unknown[] };
        }
      ).data.tasks,
    ).toEqual([]);
  });
});
