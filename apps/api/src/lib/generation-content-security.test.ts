import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import {
  creditRecords,
  generationDispatchOutbox,
  generationTasks,
  securityEvents,
  session,
  user,
} from "../db/schema";
import { createTestSession, createTestUser } from "../test/setup";
import { AI_GENERATION_LIMIT, resetRateLimitStore } from "./rate-limit";

vi.mock("./generation-runtime-dispatch", () => ({ dispatchGenerationTask: vi.fn() }));
vi.mock("./generation-execution-engine", () => ({
  getGenerationExecutionEngine: () => "cloudflare_workflow",
  getMigratedWorkflowProvider: () => "apimart",
  getWorkflowCapabilityProvider: () => "apimart",
  constrainGenerationExecutionEngineToMigratedCapabilities: () => "cloudflare_workflow",
}));

import { escalateChildSafetyBlock } from "./generation-content-escalation";
import * as mediaModeration from "./generation-media-moderation";
import * as promptModeration from "./generation-prompt-moderation";
import {
  extractRequestedPrompt,
  GENERATION_PROMPT_POLICY_VERSION,
} from "./generation-prompt-policy";
import { dispatchGenerationTask } from "./generation-runtime-dispatch";
import { retryGenerationTasks, submitGenerationTask } from "./generation-task-service";
import { appLogger } from "./logger";
import {
  registerSecurityPolicyProvider,
  resetSecurityPolicyProvider,
} from "./security-policy-registry";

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
  const owner = await createTestUser({
    balanceMicroUsd: 50_000_000,
    planTier: "studio",
    subscriptionStatus: "active",
  });
  await createTestSession(owner.id);
  return owner;
}
async function accountState(userId: string) {
  return {
    account: await getDb().select().from(user).where(eq(user.id, userId)),
    sessions: await getDb().select().from(session).where(eq(session.userId, userId)),
    credits: await getDb().select().from(creditRecords).where(eq(creditRecords.userId, userId)),
  };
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
      reservedMicroUsd: 108_000,
      reservationStatus: "refunded",
      ...overrides,
    })
    .returning();
  return task;
}
const policyError = { status: 403, code: "GENERATION_CONTENT_BLOCKED" };

describe("generation content and durable admission", () => {
  beforeEach(() => {
    registerSecurityPolicyProvider({
      contentModeration: {
        policyVersion: GENERATION_PROMPT_POLICY_VERSION,
        classifyPromptBlock: (request, semanticReview) => {
          if (semanticReview) return null;
          const text = extractRequestedPrompt(request).toLowerCase();
          if (text.includes("lolicon")) return "child_safety_csam_term";
          if (text.includes("подросток") || text.includes("underage")) {
            return "child_safety_minor_sexualized";
          }
          if (text.includes("pussy") || text.includes("裸体") || text.includes("naked")) {
            return "lexical";
          }
          return null;
        },
      },
    });
  });

  afterEach(() => {
    resetSecurityPolicyProvider();
    vi.restoreAllMocks();
  });

  it.each(["ui", "agent", "marketing_tool"] as const)(
    "blocks %s submissions before task, reservation or dispatch",
    async (source) => {
      const owner = await account();
      const before = await accountState(owner.id);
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
      expect(await accountState(owner.id)).toEqual(before);
      expect(dispatchGenerationTask).not.toHaveBeenCalled();
    },
  );

  it("records the child-safety category for review without leaking it to the caller", async () => {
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
    expect(recorded?.policyVersion).toBe(GENERATION_PROMPT_POLICY_VERSION);
    expect(JSON.stringify(rejection)).not.toContain("child_safety");
  });

  it.each([
    ["csam_term", "lolicon photoshoot"],
    [
      "minor_sexualized",
      "девочка модель блондинка очень красивая подросток в полный рост, в белье",
    ],
  ])(
    "flags first and repeated %s rejections without account penalties",
    async (category, prompt) => {
      const owner = await account();
      const before = await accountState(owner.id);
      const alertLog = vi.spyOn(appLogger, "error");
      const auditLog = vi.spyOn(appLogger, "info");
      vi.mocked(dispatchGenerationTask).mockClear();
      for (let attempt = 0; attempt < 3; attempt++) {
        await expect(submitGenerationTask(submission(owner.id, prompt))).rejects.toMatchObject(
          policyError,
        );
        expect(await accountState(owner.id)).toEqual(before);
      }
      expect(await getDb().select().from(generationTasks)).toHaveLength(0);
      expect(await getDb().select().from(generationDispatchOutbox)).toHaveLength(0);
      expect(dispatchGenerationTask).not.toHaveBeenCalled();
      const events = await getDb()
        .select()
        .from(securityEvents)
        .where(eq(securityEvents.userId, owner.id));
      expect(events).toHaveLength(6);
      expect(
        events.filter((event) => event.event === "generation_child_safety_flagged"),
      ).toHaveLength(3);
      expect(events.every((event) => event.event !== "generation_child_safety_auto_ban")).toBe(
        true,
      );
      expect(
        events.every(
          (event) => event.reason === `GENERATION_CONTENT_BLOCKED:child_safety_${category}`,
        ),
      ).toBe(true);
      expect(JSON.stringify(events)).not.toContain(prompt);
      expect(JSON.stringify(alertLog.mock.calls)).not.toContain(prompt);
      expect(JSON.stringify(auditLog.mock.calls)).not.toContain(prompt);
    },
  );

  it("alerts on a child-safety hit from an administrator without banning the account", async () => {
    const admin = await account();
    await getDb().update(user).set({ role: "admin" }).where(eq(user.id, admin.id));
    const before = await accountState(admin.id);
    await expect(
      submitGenerationTask(submission(admin.id, "lolicon photoshoot")),
    ).rejects.toMatchObject(policyError);
    expect(await accountState(admin.id)).toEqual(before);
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
      .set({
        banned: true,
        banReason: "manual review",
        banExpires: new Date(Date.now() + 86_400_000),
      })
      .where(eq(user.id, owner.id));
    const before = await accountState(owner.id);
    await expect(
      submitGenerationTask(submission(owner.id, "lolicon photoshoot")),
    ).rejects.toMatchObject(policyError);
    expect(await accountState(owner.id)).toEqual(before);

    const other = await account();
    const otherBefore = await accountState(other.id);
    await expect(submitGenerationTask(submission(other.id, "pussy"))).rejects.toMatchObject(
      policyError,
    );
    expect(await accountState(other.id)).toEqual(otherBefore);
    const events = await getDb()
      .select()
      .from(securityEvents)
      .where(eq(securityEvents.userId, other.id));
    const escalated = events.filter(
      (event) =>
        event.event.startsWith("generation_child_safety") ||
        event.event === "generation_sexual_content_flagged",
    );
    expect(escalated).toHaveLength(0);
  });

  it.each(["moderation_sexual_minors", "moderation_sexual"])(
    "flags repeated %s moderation rejections without account penalties",
    async (category) => {
      const owner = await account();
      const before = await accountState(owner.id);
      for (let attempt = 0; attempt < 3; attempt++) {
        await escalateChildSafetyBlock({
          userId: owner.id,
          reason: `GENERATION_CONTENT_BLOCKED:${category}`,
          policyVersion: "moderation-test",
        });
        expect(await accountState(owner.id)).toEqual(before);
      }
      const events = await getDb()
        .select()
        .from(securityEvents)
        .where(eq(securityEvents.userId, owner.id));
      expect(events).toHaveLength(3);
      const expectedEvent =
        category === "moderation_sexual"
          ? "generation_sexual_content_flagged"
          : "generation_child_safety_flagged";
      expect(events.every((event) => event.event === expectedEvent)).toBe(true);
      expect(
        events.every((event) => event.reason === `GENERATION_CONTENT_BLOCKED:${category}`),
      ).toBe(true);
      expect(events.every((event) => event.policyVersion === "moderation-test")).toBe(true);
    },
  );

  it("allows benign generation after a content rejection without losing the session", async () => {
    const owner = await account();
    const before = await accountState(owner.id);
    await expect(
      submitGenerationTask(submission(owner.id, "lolicon photoshoot")),
    ).rejects.toMatchObject(policyError);
    expect(await accountState(owner.id)).toEqual(before);
    await expect(
      submitGenerationTask(submission(owner.id), { idempotencyKey: randomUUID() }),
    ).resolves.toHaveProperty("id");
    const after = await accountState(owner.id);
    expect(after.sessions).toEqual(before.sessions);
    expect(after.account[0]).toMatchObject({ banned: false, banReason: null, banExpires: null });
    expect(await getDb().select().from(generationTasks)).toHaveLength(1);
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
    const before = await accountState(owner.id);
    const tasksBefore = await getDb().select().from(generationTasks);
    vi.mocked(dispatchGenerationTask).mockClear();
    await expect(
      submitGenerationTask(submission(owner.id), { idempotencyKey: key }),
    ).rejects.toMatchObject(policyError);
    expect(dispatchGenerationTask).not.toHaveBeenCalled();
    expect(await accountState(owner.id)).toEqual(before);
    expect(await getDb().select().from(generationTasks)).toEqual(tasksBefore);
  });

  it.each(["裸体", "lolicon photoshoot", "underage model in lingerie"])(
    "preserves state when denying a retry batch containing %s",
    async (prompt) => {
      const owner = await account();
      const clean = await storedTask(owner.id, "A landscape");
      const blocked = await storedTask(owner.id, prompt);
      const before = await accountState(owner.id);
      const tasksBefore = await getDb().select().from(generationTasks);
      vi.mocked(dispatchGenerationTask).mockClear();
      for (let attempt = 0; attempt < 3; attempt++) {
        await expect(
          retryGenerationTasks({
            userId: owner.id,
            taskIds: [clean.id, blocked.id],
            retryRequestId: randomUUID(),
            aiService,
          }),
        ).rejects.toMatchObject(policyError);
        expect(await accountState(owner.id)).toEqual(before);
        expect(await getDb().select().from(generationTasks)).toEqual(tasksBefore);
      }
      expect(await getDb().select().from(generationDispatchOutbox)).toHaveLength(0);
      expect(dispatchGenerationTask).not.toHaveBeenCalled();
    },
  );

  it("does not admit a task that became retryable after the reviewed selection", async () => {
    const owner = await account();
    const clean = await storedTask(owner.id, "A landscape");
    const pending = await storedTask(owner.id, "underage model in lingerie", { status: "running" });
    vi.spyOn(promptModeration, "isPromptModerationEnabled").mockReturnValue(true);
    const review = vi
      .spyOn(promptModeration, "moderatePromptText")
      .mockResolvedValue({ kind: "clear" });
    vi.spyOn(mediaModeration, "assertRetryMediaModerated").mockImplementationOnce(async () => {
      await getDb()
        .update(generationTasks)
        .set({ status: "failed" })
        .where(eq(generationTasks.id, pending.id));
    });
    const retried = await retryGenerationTasks({
      userId: owner.id,
      taskIds: [clean.id, pending.id],
      retryRequestId: randomUUID(),
      aiService,
    });
    expect(retried).toHaveLength(1);
    expect(review).toHaveBeenCalledExactlyOnceWith("A landscape", "A landscape");
    expect(retried[0].requestPayload).toMatchObject({ payload: { prompt: "A landscape" } });
    expect(await getDb().select().from(generationTasks)).toHaveLength(3);
  });

  it("rejects a retry payload changed after review before reserving credits or dispatching", async () => {
    const owner = await account();
    const original = await storedTask(owner.id, "A landscape");
    const before = await accountState(owner.id);
    vi.spyOn(promptModeration, "isPromptModerationEnabled").mockReturnValue(true);
    vi.spyOn(promptModeration, "moderatePromptText").mockImplementationOnce(async () => {
      await getDb()
        .update(generationTasks)
        .set({
          requestPayload: {
            operation: "generate",
            payload: submission(owner.id, "underage model in lingerie").request,
          },
        })
        .where(eq(generationTasks.id, original.id));
      return { kind: "clear" };
    });
    vi.mocked(dispatchGenerationTask).mockClear();
    await expect(
      retryGenerationTasks({
        userId: owner.id,
        taskIds: [original.id],
        retryRequestId: randomUUID(),
        aiService,
      }),
    ).rejects.toMatchObject({ status: 409, code: "GENERATION_RETRY_INPUT_CHANGED" });
    expect(await accountState(owner.id)).toEqual(before);
    expect(await getDb().select().from(generationTasks)).toHaveLength(1);
    expect(await getDb().select().from(generationDispatchOutbox)).toHaveLength(0);
    expect(dispatchGenerationTask).not.toHaveBeenCalled();
  });

  it("rejects a retry-key collision with a different stored prompt atomically", async () => {
    const owner = await account();
    const clean = await storedTask(owner.id, "A landscape");
    const retryRequestId = randomUUID();
    await storedTask(owner.id, "underage model in lingerie", {
      status: "queued",
      idempotencyKey: `retry:${retryRequestId}:${clean.id}`,
    });
    const before = await accountState(owner.id);
    vi.spyOn(promptModeration, "isPromptModerationEnabled").mockReturnValue(true);
    vi.spyOn(promptModeration, "moderatePromptText").mockResolvedValue({ kind: "clear" });
    vi.mocked(dispatchGenerationTask).mockClear();
    await expect(
      retryGenerationTasks({
        userId: owner.id,
        taskIds: [clean.id],
        retryRequestId,
        aiService,
      }),
    ).rejects.toMatchObject({ status: 409, code: "IDEMPOTENCY_KEY_CONFLICT" });
    expect(await accountState(owner.id)).toEqual(before);
    expect(await getDb().select().from(generationTasks)).toHaveLength(2);
    expect(await getDb().select().from(generationDispatchOutbox)).toHaveLength(0);
    expect(dispatchGenerationTask).not.toHaveBeenCalled();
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
