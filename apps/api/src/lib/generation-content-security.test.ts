import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import { creditRecords, generationDispatchOutbox, generationTasks, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import { AI_GENERATION_LIMIT, resetRateLimitStore } from "./rate-limit";

vi.mock("./generation-runtime-dispatch", () => ({ dispatchGenerationTask: vi.fn() }));
vi.mock("./generation-execution-engine", () => ({
  getGenerationExecutionEngine: () => "cloudflare_workflow",
  getMigratedWorkflowProvider: () => "apimart",
  getWorkflowCapabilityProvider: () => "apimart",
  constrainGenerationExecutionEngineToMigratedCapabilities: () => "cloudflare_workflow",
}));

import { dispatchGenerationTask } from "./generation-runtime-dispatch";
import { retryGenerationTasks, submitGenerationTask } from "./generation-task-service";

const aiService = { canExecuteModel: () => true, canExecuteProvider: () => true };
function submission(userId: string, prompt = "A clothed portrait") {
  return {
    type: "image_generate" as const,
    userId,
    projectId: null,
    aiService,
    request: {
      prompt,
      model: "seedream-5-pro" as const,
      aspectRatio: "1:1" as const,
      imageSize: "2K" as const,
      numberOfImages: 1,
    },
  };
}
async function account() {
  return createTestUser({
    credits: 5000,
    planTier: "studio",
    subscriptionStatus: "active",
    subscriptionGrantedAt: `${new Date().toISOString().slice(0, 7)}-01`,
  });
}
async function storedTask(
  userId: string,
  prompt: string,
  overrides: Partial<typeof generationTasks.$inferInsert> = {},
) {
  const input = submission(userId, prompt);
  const [task] = await getDb()
    .insert(generationTasks)
    .values({
      userId,
      type: "image_generate",
      status: "failed",
      provider: "apimart",
      providerModel: input.request.model,
      requestPayload: { operation: "generate", payload: input.request },
      creditsReservationStatus: "refunded",
      ...overrides,
    })
    .returning();
  return task;
}
const policyError = { status: 403, code: "GENERATION_CONTENT_BLOCKED" };

describe("generation content and durable admission", () => {
  it.each(["ui", "agent", "marketing_tool"] as const)(
    "blocks %s submissions before task, reservation or dispatch",
    async (source) => {
      const owner = await account();
      vi.mocked(dispatchGenerationTask).mockClear();
      await expect(
        submitGenerationTask(
          { ...submission(owner.id, "pussy"), source },
          { idempotencyKey: randomUUID() },
        ),
      ).rejects.toMatchObject(policyError);
      expect(await getDb().select().from(generationTasks)).toHaveLength(0);
      expect(await getDb().select().from(creditRecords)).toHaveLength(0);
      expect(await getDb().select().from(generationDispatchOutbox)).toHaveLength(0);
      expect((await getDb().select().from(user))[0].credits).toBe(5000);
      expect(dispatchGenerationTask).not.toHaveBeenCalled();
    },
  );

  it("blocks edit/video prompts through the shared service", async () => {
    const owner = await account();
    const base = submission(owner.id);
    await expect(
      submitGenerationTask({
        ...base,
        type: "image_inpaint",
        request: {
          projectId: randomUUID(),
          prompt: "裸体",
          imageData: "https://example.com/a.png",
          maskData: "https://example.com/mask.png",
        },
      }),
    ).rejects.toMatchObject(policyError);
    await expect(
      submitGenerationTask({
        ...base,
        type: "video_generate",
        request: {
          projectId: randomUUID(),
          prompt: "naked",
          model: "seedance-v1.5-pro",
          duration: 5,
          aspectRatio: "16:9",
        },
      }),
    ).rejects.toMatchObject(policyError);
    expect(await getDb().select().from(generationTasks)).toHaveLength(0);
  });

  it("rejects a historical blocked payload on replay even when the incoming prompt is clean", async () => {
    const owner = await account();
    const key = randomUUID();
    await storedTask(owner.id, "naked", { status: "queued", idempotencyKey: key });
    vi.mocked(dispatchGenerationTask).mockClear();
    await expect(
      submitGenerationTask(submission(owner.id), { idempotencyKey: key }),
    ).rejects.toMatchObject(policyError);
    expect(dispatchGenerationTask).not.toHaveBeenCalled();
    expect(await getDb().select().from(creditRecords)).toHaveLength(0);
  });

  it("rejects an entire retry batch containing blocked historical content without charging", async () => {
    const owner = await account();
    const clean = await storedTask(owner.id, "A landscape");
    const blocked = await storedTask(owner.id, "裸体");
    await expect(
      retryGenerationTasks({
        userId: owner.id,
        taskIds: [clean.id, blocked.id],
        retryRequestId: randomUUID(),
        aiService,
      }),
    ).rejects.toMatchObject(policyError);
    expect(await getDb().select().from(generationTasks)).toHaveLength(2);
    expect(await getDb().select().from(creditRecords)).toHaveLength(0);
  });

  it("shares a durable limit across sources and retries, including deleted/completed tasks", async () => {
    const owner = await account();
    const tasks = [];
    for (let i = 0; i < AI_GENERATION_LIMIT.maxRequests; i++) {
      tasks.push(
        await storedTask(owner.id, "A landscape", {
          deletedAt: new Date(),
          status: i % 2 ? "succeeded" : "failed",
        }),
      );
    }
    resetRateLimitStore(); // A process restart cannot reset the generation budget.
    for (const source of ["ui", "agent", "marketing_tool"] as const) {
      await expect(
        submitGenerationTask({ ...submission(owner.id), source }, { idempotencyKey: randomUUID() }),
      ).rejects.toMatchObject({ status: 429, code: "RATE_LIMITED" });
    }
    await expect(
      retryGenerationTasks({
        userId: owner.id,
        taskIds: [tasks[0].id],
        retryRequestId: randomUUID(),
        aiService,
      }),
    ).rejects.toMatchObject({ status: 429, code: "RATE_LIMITED" });
    expect(await getDb().select().from(creditRecords)).toHaveLength(0);
  });

  it("serializes concurrent submissions at the last budget slot and still allows idempotent replay", async () => {
    const owner = await account();
    for (let i = 0; i < AI_GENERATION_LIMIT.maxRequests - 1; i++)
      await storedTask(owner.id, "A landscape");
    const keys = [randomUUID(), randomUUID()];
    const results = await Promise.allSettled(
      keys.map((idempotencyKey) => submitGenerationTask(submission(owner.id), { idempotencyKey })),
    );
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({
      reason: { code: "RATE_LIMITED" },
    });
    const index = results.findIndex((result) => result.status === "fulfilled");
    const first = results[index];
    if (first.status !== "fulfilled") throw new Error("Expected successful task");
    const replay = await submitGenerationTask(submission(owner.id), {
      idempotencyKey: keys[index],
    });
    expect(replay.id).toBe(first.value.id);
    expect(await getDb().select().from(generationTasks)).toHaveLength(
      AI_GENERATION_LIMIT.maxRequests,
    );
    // The limit expires; ordinary generation resumes without clearing history.
    await getDb()
      .update(generationTasks)
      .set({ createdAt: new Date(Date.now() - 61_000) })
      .where(eq(generationTasks.userId, owner.id));
    await expect(
      submitGenerationTask(submission(owner.id), { idempotencyKey: randomUUID() }),
    ).resolves.toHaveProperty("id");
  });
});
