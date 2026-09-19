import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import {
  creditRecords,
  generationDispatchOutbox,
  generationTasks,
  securityEvents,
  user,
} from "../db/schema";
import { createTestUser } from "../test/setup";
import { AI_GENERATION_LIMIT, resetRateLimitStore } from "./rate-limit";

vi.mock("./generation-runtime-dispatch", () => ({ dispatchGenerationTask: vi.fn() }));
vi.mock("./generation-execution-engine", () => ({
  getGenerationExecutionEngine: () => "cloudflare_workflow",
  getMigratedWorkflowProvider: () => "apimart",
  getWorkflowCapabilityProvider: () => "apimart",
  constrainGenerationExecutionEngineToMigratedCapabilities: () => "cloudflare_workflow",
}));

import { escalateChildSafetyBlock } from "./generation-content-escalation";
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

  it("records the child-safety category for admins without leaking it to the caller", async () => {
    const owner = await account();
    const rejection = await submitGenerationTask(
      submission(
        owner.id,
        "девочка модель блондинка очень красивая подросток в полный рост, в белье",
      ),
    ).catch((error: unknown) => error);
    expect(rejection).toMatchObject({
      status: 403,
      code: "GENERATION_CONTENT_BLOCKED",
      details: undefined,
    });
    const events = await getDb()
      .select()
      .from(securityEvents)
      .where(eq(securityEvents.userId, owner.id));
    const recorded = events.find((event) => event.event === "generation_rejected");
    expect(recorded?.reason).toBe("GENERATION_CONTENT_BLOCKED:child_safety_minor_sexualized");
    expect(recorded?.policyVersion).toBe("lexical-v3");
    expect(JSON.stringify(rejection)).not.toContain("child_safety");
  });

  it("bans the account on an unambiguous child-safety term", async () => {
    const owner = await account();
    await expect(
      submitGenerationTask(submission(owner.id, "loli photoshoot")),
    ).rejects.toMatchObject(policyError);
    const [banned] = await getDb().select().from(user).where(eq(user.id, owner.id));
    expect(banned.banned).toBe(true);
    expect(banned.banReason).toContain("child safety csam_term");
    expect(banned.banReason).not.toContain("loli");
    const events = await getDb()
      .select()
      .from(securityEvents)
      .where(eq(securityEvents.userId, owner.id));
    expect(events.map((event) => event.event)).toEqual([
      "generation_rejected",
      "generation_child_safety_auto_ban",
    ]);
  });

  it("flags the first ambiguous hit and bans the second", async () => {
    const owner = await account();
    const ambiguous = "девочка модель блондинка очень красивая подросток в полный рост, в белье";
    await expect(submitGenerationTask(submission(owner.id, ambiguous))).rejects.toMatchObject(
      policyError,
    );
    const [afterFirst] = await getDb().select().from(user).where(eq(user.id, owner.id));
    expect(afterFirst.banned).toBe(false);

    await expect(submitGenerationTask(submission(owner.id, ambiguous))).rejects.toMatchObject(
      policyError,
    );
    const [afterSecond] = await getDb().select().from(user).where(eq(user.id, owner.id));
    expect(afterSecond.banned).toBe(true);
    expect(afterSecond.banReason).toContain("child safety minor_sexualized");
  });

  it("alerts on a child-safety hit from an administrator without banning the account", async () => {
    const admin = await account();
    await getDb().update(user).set({ role: "admin" }).where(eq(user.id, admin.id));
    await expect(
      submitGenerationTask(submission(admin.id, "loli photoshoot")),
    ).rejects.toMatchObject(policyError);
    const [unchanged] = await getDb().select().from(user).where(eq(user.id, admin.id));
    expect(unchanged.banned).toBe(false);
    const events = await getDb()
      .select()
      .from(securityEvents)
      .where(eq(securityEvents.userId, admin.id));
    expect(events.map((event) => event.event)).toContain("generation_child_safety_flagged");
  });

  it("leaves banned accounts and unrelated rejections alone", async () => {
    const owner = await account();
    await getDb()
      .update(user)
      .set({ banned: true, banReason: "manual review" })
      .where(eq(user.id, owner.id));
    await expect(
      submitGenerationTask(submission(owner.id, "loli photoshoot")),
    ).rejects.toMatchObject(policyError);
    const [unchanged] = await getDb().select().from(user).where(eq(user.id, owner.id));
    expect(unchanged.banReason).toBe("manual review");

    const other = await account();
    await expect(submitGenerationTask(submission(other.id, "pussy"))).rejects.toMatchObject(
      policyError,
    );
    const [notFlagged] = await getDb().select().from(user).where(eq(user.id, other.id));
    expect(notFlagged.banned).toBe(false);
    const events = await getDb()
      .select()
      .from(securityEvents)
      .where(eq(securityEvents.userId, other.id));
    const escalated = events.filter((event) => event.event.startsWith("generation_child_safety"));
    expect(escalated).toHaveLength(0);
  });

  it("bans immediately on the moderation child-safety category", async () => {
    const owner = await account();
    await escalateChildSafetyBlock({
      userId: owner.id,
      reason: "GENERATION_CONTENT_BLOCKED:moderation_sexual_minors",
    });
    const [banned] = await getDb().select().from(user).where(eq(user.id, owner.id));
    expect(banned.banned).toBe(true);
    expect(banned.banReason).toContain("moderation_sexual_minors");
  });

  it("flags adult moderation content without banning or escalating the threshold", async () => {
    const owner = await account();
    await escalateChildSafetyBlock({
      userId: owner.id,
      reason: "GENERATION_CONTENT_BLOCKED:moderation_sexual",
    });
    const [flagged] = await getDb().select().from(user).where(eq(user.id, owner.id));
    expect(flagged.banned).toBe(false);
    const events = await getDb()
      .select()
      .from(securityEvents)
      .where(eq(securityEvents.userId, owner.id));
    expect(events.map((event) => event.event)).toEqual(["generation_child_safety_flagged"]);
  });

  it("does not escalate an unrecognized audit reason", async () => {
    const owner = await account();
    await escalateChildSafetyBlock({
      userId: owner.id,
      reason: "GENERATION_CONTENT_BLOCKED:indirect_instruction",
    });
    expect(await getDb().select().from(securityEvents)).toHaveLength(0);
  });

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
