import { randomUUID } from "node:crypto";
import { BERRYON_ACCOUNT_LIMITS, quoteImageMicroUsd } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { balanceLedger, generationTasks, user } from "../../db/schema";
import { submitGenerationTask } from "../../lib/generation-task-service";
import {
  registerSecurityPolicyProvider,
  resetSecurityPolicyProvider,
} from "../../lib/security-policy-registry";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices, type MockAIService, type MockR2Service } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

let currentSessionUserId = `generate-test-user-${randomUUID()}`;

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockImplementation(async () => ({
    user: {
      id: currentSessionUserId,
      name: "Test User",
      email: `${currentSessionUserId}@example.com`,
    },
    session: {
      id: `test-session-${currentSessionUserId}`,
    },
  })),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

import generateRoute from "./generate";

const TODAY_LOCAL = new Date().toISOString().slice(0, 10);
const CURRENT_MONTH_START = `${TODAY_LOCAL.slice(0, 7)}-01`;

function createTestApp(overrides?: { aiService?: MockAIService; r2Service?: MockR2Service }) {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();

  app.use(
    "*",
    servicesMiddleware({
      aiService: overrides?.aiService ?? aiService,
      r2Service: overrides?.r2Service ?? r2Service,
    }),
  );
  app.route("/generate", generateRoute);

  return {
    app,
    aiService: overrides?.aiService ?? aiService,
    r2Service: overrides?.r2Service ?? r2Service,
  };
}

function requestGenerate(app: Hono, body: Record<string, unknown>, key?: string) {
  return app.request("/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(key && { "Idempotency-Key": key }) },
    body: JSON.stringify(body),
  });
}
async function seedActiveTasks(projectId: string, userId: string, count: number) {
  const db = getDb();

  await db.insert(generationTasks).values(
    Array.from({ length: count }, (_, index) => ({
      projectId,
      userId,
      type: "image_generate" as const,
      status: "queued" as const,
      priority: 0,
      requestPayload: { prompt: `queued-${index}` },
      provider: "fal",
      providerModel: "nano-banana-2",
      reservedMicroUsd: 50,
      reservationStatus: "reserved" as const,
      attemptCount: 0,
    })),
  );
}

async function activateProPlan(userId: string) {
  await getDb()
    .update(user)
    .set({
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionGrantedAt: CURRENT_MONTH_START,
    })
    .where(eq(user.id, userId));
}

describe("AI Image Generation Route", () => {
  let testUser: { id: string; balanceMicroUsd: number };
  let testProject: { id: string };

  beforeEach(async () => {
    currentSessionUserId = `generate-test-user-${randomUUID()}`;
    testUser = await createTestUser({
      id: currentSessionUserId,
      balanceMicroUsd: 10_000_000,
    });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /generate", () => {
    it("rejects a direct authenticated HTTP request blocked by a registered content policy", async () => {
      registerSecurityPolicyProvider({
        contentModeration: {
          classifyPromptBlock: (request) =>
            typeof request === "object" &&
            request !== null &&
            "prompt" in request &&
            String(request.prompt).includes("blocked-fixture")
              ? "lexical"
              : null,
        },
      });
      try {
        const { app } = createTestApp();
        const response = await requestGenerate(app, {
          projectId: testProject.id,
          prompt: "blocked-fixture scene",
          model: "seedream-5-pro",
          aspectRatio: "1:1",
          imageSize: "2K",
        });
        expect(response.status).toBe(403);
        expect(await response.json()).toMatchObject({
          success: false,
          error: { code: "GENERATION_CONTENT_BLOCKED", message: "Not allowed" },
        });
        expect(await getDb().select().from(generationTasks)).toHaveLength(0);
        expect(await getDb().select().from(balanceLedger)).toHaveLength(0);
      } finally {
        resetSecurityPolicyProvider();
      }
    });

    it("validates and enforces even a zero image cap before reserving credits", async () => {
      const { app } = createTestApp();
      const input = {
        projectId: testProject.id,
        prompt: "a queued cat",
        model: "nano-banana-2",
        aspectRatio: "1:1",
      };
      for (const approvedMicroUsd of [-1, 0.5, "18000"]) {
        expect((await requestGenerate(app, { ...input, approvedMicroUsd })).status).toBe(400);
      }
      const key = randomUUID();
      const denied = await requestGenerate(app, { ...input, approvedMicroUsd: 0 }, key);
      expect(denied.status).toBe(409);
      expect(await denied.json()).toMatchObject({
        error: { code: "QUOTE_CHANGED", details: { microUsd: 18_000 } },
      });
      expect(await getDb().select().from(generationTasks)).toHaveLength(0);
      expect(await getDb().select().from(balanceLedger)).toHaveLength(0);
      const confirmed = { ...input, approvedMicroUsd: 18_000 };
      expect((await requestGenerate(app, confirmed, key)).status).toBe(201);
      expect((await requestGenerate(app, confirmed, key)).status).toBe(201);
      expect(await getDb().select().from(generationTasks)).toMatchObject([
        { idempotencyKey: key, reservedMicroUsd: 18_000 },
      ]);
      expect(await getDb().select().from(balanceLedger)).toHaveLength(1);
    });

    it("accepts a zero self-host cap without debiting the balance", async () => {
      vi.stubEnv("SELF_HOST_MODE", "true");
      try {
        const { app } = createTestApp();
        const response = await requestGenerate(app, {
          projectId: testProject.id,
          prompt: "a queued cat",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          approvedMicroUsd: 0,
        });
        expect(response.status).toBe(201);
        expect(await getDb().select().from(generationTasks)).toMatchObject([
          { reservedMicroUsd: 0, reservationStatus: "reserved" },
        ]);
        expect(await getDb().select().from(balanceLedger)).toHaveLength(0);
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("keeps Agent admission and replay checks without requiring a dollar approval in self-host", async () => {
      vi.stubEnv("SELF_HOST_MODE", "true");
      try {
        const { aiService } = createTestApp();
        const input = {
          type: "image_generate",
          source: "agent",
          userId: testUser.id,
          projectId: testProject.id,
          aiService,
          request: {
            projectId: testProject.id,
            prompt: "a queued cat",
            model: "nano-banana-2",
            imageSize: "1K",
            aspectRatio: "1:1",
            numberOfImages: 1,
          },
        } as const;
        const beforeReserve = vi
          .fn()
          .mockRejectedValueOnce(new Error("Slot no longer active"))
          .mockResolvedValue(undefined);
        const options = {
          approvedMicroUsd: 123,
          approvalIsCap: false,
          beforeReserve,
          idempotencyKey: randomUUID(),
        };
        await expect(submitGenerationTask(input, options)).rejects.toThrow("Slot no longer active");
        expect(await getDb().select().from(generationTasks)).toHaveLength(0);
        const task = await submitGenerationTask(input, options);
        const replay = await submitGenerationTask(input, options);
        expect(replay.id).toBe(task.id);
        expect(beforeReserve).toHaveBeenCalledTimes(2);
        expect(await getDb().select().from(generationTasks)).toMatchObject([
          { reservedMicroUsd: 0 },
        ]);
        expect(await getDb().select().from(balanceLedger)).toHaveLength(0);
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it.each([17_999, 18_001])(
      "rejects a changed exact Agent slot quote of %i",
      async (approvedMicroUsd) => {
        const { aiService } = createTestApp();
        const beforeReserve = vi.fn();
        await expect(
          submitGenerationTask(
            {
              type: "image_generate",
              source: "agent",
              userId: testUser.id,
              projectId: testProject.id,
              aiService,
              request: {
                projectId: testProject.id,
                prompt: "a queued cat",
                model: "nano-banana-2",
                imageSize: "1K",
                aspectRatio: "1:1",
                numberOfImages: 1,
              },
            },
            { approvedMicroUsd, approvalIsCap: false, beforeReserve },
          ),
        ).rejects.toMatchObject({
          code: "QUOTE_CHANGED",
          status: 409,
          message: "Slot price changed",
        });
        expect(beforeReserve).not.toHaveBeenCalled();
        expect(await getDb().select().from(generationTasks)).toHaveLength(0);
        expect(await getDb().select().from(balanceLedger)).toHaveLength(0);
      },
    );

    it("returns a queued image generation task instead of a completed image", async () => {
      const { app, aiService, r2Service } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "a queued cat",
        model: "nano-banana-2",
        aspectRatio: "1:1",
      });

      expect(res.status).toBe(201);

      const json: any = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.task).toMatchObject({
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "queued",
        provider: "apimart",
        providerModel: "nano-banana-2",
        reservedMicroUsd: 18_000,
        reservationStatus: "reserved",
        results: null,
      });

      expect(aiService.getGenerateCalls()).toHaveLength(0);
      expect(r2Service.getUploadCalls()).toHaveLength(0);

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, json.data.task.id));
      expect(tasks).toHaveLength(1);
      expect(tasks[0].status).toBe("queued");
    });

    it("reserves the list price plus the usage margin when the image task is submitted", async () => {
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "reserve the price for image",
        model: "nano-banana-2",
        imageSize: "1K",
      });

      expect(res.status).toBe(201);

      const db = getDb();
      const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updatedUser.balanceMicroUsd).toBe(9_982_000);

      const records = await db
        .select()
        .from(balanceLedger)
        .where(eq(balanceLedger.userId, testUser.id));
      expect(records).toHaveLength(1);
      expect(records[0].amountMicroUsd).toBe(-18_000);
      expect(records[0].type).toBe("generation");

      const json: any = await res.json();
      expect(records[0].metadata).toMatchObject({
        taskId: json.data.task.id,
      });
    });

    it("maps an insufficient balance to a rejected submission without a task or reservation", async () => {
      await cleanupDatabase();
      currentSessionUserId = `generate-test-user-${randomUUID()}`;
      // nano-banana-2 @ 1K costs $0.015; a $0.01 balance makes the reservation fail.
      testUser = await createTestUser({
        id: currentSessionUserId,
        balanceMicroUsd: 10_000,
      });
      testProject = await createTestProject(testUser.id);
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "too expensive",
        model: "nano-banana-2",
      });

      expect(res.status).toBe(402);

      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("INSUFFICIENT_BALANCE");

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(0);

      const records = await db
        .select()
        .from(balanceLedger)
        .where(eq(balanceLedger.userId, testUser.id));
      expect(records).toHaveLength(0);
    });

    it("rejects queueing when the selected model provider is unavailable", async () => {
      const { app, aiService } = createTestApp();
      (aiService as any).canExecuteModel = vi.fn().mockImplementation((modelId: string) => {
        return modelId !== "nano-banana-2";
      });

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "fal-backed prompt",
        model: "nano-banana-2",
      });

      expect(res.status).toBe(503);

      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("MODEL_PROVIDER_UNAVAILABLE");

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(0);

      const records = await db
        .select()
        .from(balanceLedger)
        .where(eq(balanceLedger.userId, testUser.id));
      expect(records).toHaveLength(0);
    });

    it("rejects submissions when the user is already at the backend active task limit", async () => {
      const freeActiveTaskLimit = BERRYON_ACCOUNT_LIMITS.maxActiveGenerationTasks;
      await seedActiveTasks(testProject.id, testUser.id, freeActiveTaskLimit);
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "one too many",
        model: "nano-banana-2",
      });

      expect(res.status).toBe(429);

      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("ACTIVE_GENERATION_LIMIT_REACHED");
      expect(json.error.details).toEqual({
        limit: freeActiveTaskLimit,
        activeCount: freeActiveTaskLimit,
      });
      expect(json.error.message).toContain("Queued and running generations both count");

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(freeActiveTaskLimit);

      const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updatedUser.balanceMicroUsd).toBe(10_000_000);
    });

    it.each(["nano-banana-pro", "flux-2-pro"] as const)(
      "lets any user queue %s and reserves the quoted price",
      async (model) => {
        const quote = quoteImageMicroUsd({
          modelId: model,
          aspectRatio: "1:1",
          imageSize: "1K",
        });
        const { app } = createTestApp();

        const res = await requestGenerate(app, {
          projectId: testProject.id,
          prompt: "premium model",
          model,
          aspectRatio: "1:1",
          imageSize: "1K",
        });

        expect(res.status).toBe(201);
        const json: any = await res.json();
        expect(json.success).toBe(true);
        expect(json.error).toBeUndefined();
        expect(json.data.task).toMatchObject({
          providerModel: model,
          reservedMicroUsd: quote.microUsd,
          reservationStatus: "reserved",
        });

        const db = getDb();
        const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
        expect(updatedUser.balanceMicroUsd).toBe(10_000_000 - quote.microUsd);
        const records = await db
          .select()
          .from(balanceLedger)
          .where(eq(balanceLedger.userId, testUser.id));
        expect(records).toHaveLength(1);
        expect(records[0].amountMicroUsd).toBe(-quote.microUsd);
        expect(records[0].type).toBe("generation");
      },
    );

    it("rejects unsupported image sizes for the selected model", async () => {
      await activateProPlan(testUser.id);
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "unsupported size",
        model: "nano-banana-pro",
        imageSize: "0.5K",
      });

      expect(res.status).toBe(400);

      const json: any = await res.json();
      expect(json.success).toBe(false);

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(0);
    });

    it("rejects unsupported aspect ratios for the selected model", async () => {
      await activateProPlan(testUser.id);
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "unsupported ratio",
        model: "nano-banana-pro",
        aspectRatio: "auto",
      });

      expect(res.status).toBe(400);

      const json: any = await res.json();
      expect(json.success).toBe(false);
    });
  });

  describe("POST /generate — gpt-image-1.5", () => {
    it("rejects missing quality for gpt-image-1.5", async () => {
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "a cat",
        model: "gpt-image-1.5",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
        // no quality
      });

      expect(res.status).toBe(400);
    });

    it("rejects unsupported aspect ratio for gpt-image-1.5", async () => {
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "a cat",
        model: "gpt-image-1.5",
        aspectRatio: "16:9", // not in supportedAspectRatios
        imageSize: "1K",
        numberOfImages: 1,
        quality: "medium",
      });

      expect(res.status).toBe(400);
    });

    it("reserves the gpt-image-1.5 high@3:2 price for two images", async () => {
      await activateProPlan(testUser.id);
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "a cat",
        model: "gpt-image-1.5",
        aspectRatio: "3:2",
        imageSize: "1K",
        numberOfImages: 2,
        quality: "high",
      });

      expect(res.status).toBe(201);
      const json: any = await res.json();
      expect(json.data.task.reservedMicroUsd).toBe(477_600); // high@3:2 = $0.199, × 2, + 20%
      expect(json.data.task.provider).toBe("apimart");
      expect(json.data.task.providerModel).toBe("gpt-image-1.5");
    });

    it("silently ignores quality on non-supportsQuality models", async () => {
      const { app } = createTestApp();

      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "a cat",
        model: "nano-banana-2",
        aspectRatio: "1:1",
        imageSize: "1K",
        numberOfImages: 1,
        quality: "high", // must be ignored, not forwarded
      });

      expect(res.status).toBe(201);
    });
  });

  describe("POST /generate — animated GIF", () => {
    it("queues an animated GIF task with its frame options and GIF price", async () => {
      const { app } = createTestApp();
      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "a looping paper boat",
        model: "gpt-image-2.6-flare",
        quality: "medium",
        aspectRatio: "1:1",
        width: 640,
        height: 640,
        outputFormat: "gif",
        frameCount: 16,
        frameDurationMs: 100,
      });

      expect(res.status).toBe(201);
      const json: any = await res.json();
      expect(json.data.task).toMatchObject({ providerModel: "gpt-image-2.6-flare" });
      expect(json.data.task.requestPayload.payload).toMatchObject({
        outputFormat: "gif",
        frameCount: 16,
        frameDurationMs: 100,
        width: 640,
        height: 640,
      });
      // medium 640x640 = $0.0349 × ceil(16/9) blocks
      expect(json.data.task.reservedMicroUsd).toBe(83_760);
    });

    it("rejects GIF edits and GIF on non-gif models", async () => {
      const { app } = createTestApp();
      const base = {
        projectId: testProject.id,
        prompt: "a looping paper boat",
        quality: "medium",
        aspectRatio: "1:1",
        width: 640,
        height: 640,
        outputFormat: "gif",
        frameCount: 16,
        frameDurationMs: 100,
      };

      expect(
        (
          await requestGenerate(app, {
            ...base,
            model: "gpt-image-2.5-flare",
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await requestGenerate(app, {
            ...base,
            model: "gpt-image-2.6-flare",
            referenceImages: ["https://img.berryon.ai/reference.png"],
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await requestGenerate(app, {
            ...base,
            model: "gpt-image-2.6-flare",
            width: 1024,
            height: 1024,
          })
        ).status,
      ).toBe(400);
    });
  });

  describe("POST /generate — gpt-image-2", () => {
    const gpt2Base = () => ({
      projectId: testProject.id,
      prompt: "a cat",
      model: "gpt-image-2",
      quality: "medium",
    });

    it("rejects non-auto request without width/height", async () => {
      const { app } = createTestApp();
      const res = await requestGenerate(app, {
        ...gpt2Base(),
        aspectRatio: "1:1",
        // no width/height
      });

      expect(res.status).toBe(400);
    });

    it("allows free users to queue gpt-image-2 outside the premium blacklist", async () => {
      const { app } = createTestApp();
      const res = await requestGenerate(app, {
        ...gpt2Base(),
        aspectRatio: "auto",
        numberOfImages: 1,
      });

      expect(res.status).toBe(201);
      const json: any = await res.json();
      expect(json.data.task.requestPayload.payload).toMatchObject({ aspectRatio: "auto" });
      expect(json.data.task.requestPayload.payload.width).toBeUndefined();
      expect(json.data.task.requestPayload.payload.height).toBeUndefined();
    });

    it("rejects non-multiple-of-16 width", async () => {
      const { app } = createTestApp();
      const res = await requestGenerate(app, {
        ...gpt2Base(),
        width: 1000,
        height: 1024,
      });

      expect(res.status).toBe(400);
      const json: any = await res.json();
      expect(json.error.message).toBe("errors.gptImage2.multipleOf16");
    });

    it("rejects aspect ratio > 3:1", async () => {
      const { app } = createTestApp();
      const res = await requestGenerate(app, {
        ...gpt2Base(),
        width: 3072,
        height: 960,
      });

      expect(res.status).toBe(400);
      const json: any = await res.json();
      expect(json.error.message).toBe("errors.gptImage2.maxRatio");
    });

    it("accepts preset aspect ratio with gpt-image-2 custom dimensions", async () => {
      await activateProPlan(testUser.id);
      const { app } = createTestApp();
      const res = await requestGenerate(app, {
        ...gpt2Base(),
        aspectRatio: "1:1",
        quality: "high",
        width: 864,
        height: 1536,
        numberOfImages: 1,
      });
      expect(res.status).toBe(201);
      const json: any = await res.json();
      expect(json.data.task.provider).toBe("apimart");
      expect(json.data.task.reservedMicroUsd).toBe(420_000); // + 20%; high @ 864×1536 rounds to 1,572,864 px bucket
      expect(json.data.task.requestPayload.payload).toMatchObject({ aspectRatio: "9:16" });
      expect(json.data.task.requestPayload.metadata).toMatchObject({ displayPrompt: "a cat" });
    });

    it("preserves raw user prompt in metadata.displayPrompt when compiling Midjourney prompts", async () => {
      await activateProPlan(testUser.id);
      const { app } = createTestApp();
      const rawPrompt =
        "/imagine prompt: Gothic courtyard --p 1ncd8ze::1 26kqxbj::1 --s 300 --ar 2:3";
      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: rawPrompt,
        model: "midjourney-v8.2",
        aspectRatio: "16:9",
        imageSize: "1K",
        numberOfImages: 4,
      });

      expect(res.status).toBe(201);
      const json: any = await res.json();
      expect(json.data.task.requestPayload.metadata).toMatchObject({ displayPrompt: rawPrompt });
      // API response projects displayPrompt onto payload.prompt for UI display.
      expect(json.data.task.requestPayload.payload.prompt).toBe(rawPrompt);

      // The stored DB row keeps both raw displayPrompt and compiled execution prompt.
      const db = getDb();
      const [stored] = await db
        .select({ requestPayload: generationTasks.requestPayload })
        .from(generationTasks)
        .where(eq(generationTasks.id, json.data.task.id));
      const storedPayload = stored?.requestPayload as any;
      expect(storedPayload.metadata).toMatchObject({ displayPrompt: rawPrompt });
      expect(storedPayload.payload.prompt).toBe(
        "Gothic courtyard --s 300 --p 1ncd8ze::1 26kqxbj::1",
      );
    });

    it("reserves the 3x quote and persists editableSvg for Nano Banana 3 editable artwork mode", async () => {
      const { app } = createTestApp();
      const res = await requestGenerate(app, {
        projectId: testProject.id,
        prompt: "Minimalist ceramic vase poster",
        model: "nano-banana-3",
        aspectRatio: "3:4",
        imageSize: "1K",
        numberOfImages: 1,
        editableSvg: true,
      });

      expect(res.status).toBe(201);
      const json: any = await res.json();
      expect(json.data.task).toMatchObject({
        provider: "apimart",
        providerModel: "nano-banana-3",
        reservedMicroUsd: 120_960,
        executionEngine: "legacy_worker",
      });
      expect(json.data.task.requestPayload.payload).toMatchObject({
        model: "nano-banana-3",
        editableSvg: true,
      });
    });
  });
});
