// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("../../lib/media-resource-access", async (original) => ({
  ...(await original<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));

/**
 * AI Image Decompose Route Tests
 * POST /api/ai-images/decompose now enqueues a task — assertions mirror the
 * upscale / remove-background routes: queued task, reserved credits, no
 * synchronous provider/R2 side effects.
 */

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages, generationTasks } from "../../db/schema";
import { createFalTaskRunner } from "../../lib/fal-task-runner";
import type { ClaimedTaskExecutionPayload } from "../../lib/generation-task-repository";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices, type MockAIService, type MockR2Service } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";

let currentSessionUserId = `decompose-test-user-${randomUUID()}`;

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockImplementation(async () => ({
    user: {
      id: currentSessionUserId,
      name: "Test User",
      email: `${currentSessionUserId}@example.com`,
    },
    session: { id: `test-session-${currentSessionUserId}` },
  })),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

import decomposeRoute from "./decompose";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyJson = any;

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
  app.route("/decompose", decomposeRoute);
  return {
    app,
    aiService: overrides?.aiService ?? aiService,
    r2Service: overrides?.r2Service ?? r2Service,
  };
}

const imageUrl = "https://img.berryon.art/projects/p/images/orig.png";
const mediaGenerationImageUrl = "https://media.berryon.art/generation-results/task/layer.png";
const TODAY_LOCAL = new Date().toISOString().slice(0, 10);
describe("AI Image Decompose Route", () => {
  let testUser: { id: string; credits: number };
  let testProject: { id: string };

  beforeEach(async () => {
    currentSessionUserId = `decompose-test-user-${randomUUID()}`;
    testUser = await createTestUser({
      id: currentSessionUserId,
      credits: 1000,
      dailyGrantedAt: TODAY_LOCAL,
    });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /decompose", () => {
    it("accepts a generation result served from the media CDN", async () => {
      const { app } = createTestApp();

      const res = await app.request("/decompose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: testProject.id, imageUrl: mediaGenerationImageUrl }),
      });

      expect(res.status).toBe(201);
    });

    it("enqueues a decompose task instead of returning layers directly", async () => {
      const { app, aiService, r2Service } = createTestApp();

      const res = await app.request("/decompose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: testProject.id, imageUrl }),
      });

      expect(res.status).toBe(201);

      const json: AnyJson = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.task).toMatchObject({
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "queued",
        provider: "apimart",
        providerModel: "seedream-5-pro",
        creditsReservationStatus: "reserved",
        results: null,
      });

      // Route must NOT call provider/R2 synchronously — the worker does that.
      expect(aiService.getDecomposeCalls()).toHaveLength(0);
      expect(r2Service.getUploadCalls()).toHaveLength(0);

      // Task row persisted with operation-tagged payload.
      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, json.data.task.id));
      expect(tasks).toHaveLength(1);
      expect(tasks[0].status).toBe("queued");
      expect(tasks[0].requestPayload).toMatchObject({
        operation: "decompose",
        payload: { projectId: testProject.id, imageUrl },
      });
    });

    it("submits the first layerize attempt without reserving credits", async () => {
      const { app } = createTestApp();

      const res = await app.request("/decompose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: testProject.id, imageUrl }),
      });

      expect(res.status).toBe(201);
      const json: AnyJson = await res.json();
      expect(json.data.task.creditsReserved).toBe(0);
      expect(json.data.task.creditsReservationStatus).toBe("reserved");
      expect(json.data.task.requestPayload).toMatchObject({
        metadata: {
          layerizeBilling: {
            complimentary: true,
            userChargeCap: 0,
          },
        },
      });
    });

    it("reserves at most 32 credits while another complimentary attempt is active", async () => {
      const { app } = createTestApp();
      const request = {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: testProject.id, imageUrl }),
      };

      const first = await app.request("/decompose", request);
      expect(first.status).toBe(201);

      const second = await app.request("/decompose", request);
      expect(second.status).toBe(201);
      const json: AnyJson = await second.json();
      expect(json.data.task.creditsReserved).toBe(32);
      expect(json.data.task.requestPayload).toMatchObject({
        metadata: {
          layerizeBilling: {
            complimentary: false,
            userChargeCap: 32,
          },
        },
      });
    });

    it("reports the complimentary offer status", async () => {
      const { app } = createTestApp();
      const available = await app.request("/decompose/offer");
      expect(available.status).toBe(200);
      await expect(available.json()).resolves.toMatchObject({
        data: { complimentaryAvailable: true, userChargeCap: 32 },
      });

      await app.request("/decompose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: testProject.id, imageUrl }),
      });

      const claimed = await app.request("/decompose/offer");
      await expect(claimed.json()).resolves.toMatchObject({
        data: { complimentaryAvailable: false, userChargeCap: 32 },
      });
    });

    it("returns 503 when AI service is not configured", async () => {
      const { aiService, r2Service } = createMockServices();
      aiService.setConfigured(false);
      const { app } = createTestApp({ aiService, r2Service });

      const res = await app.request("/decompose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: testProject.id, imageUrl }),
      });

      expect(res.status).toBe(503);
    });

    it("returns 401 when no session", async () => {
      const { getSessionOrMock } = await import("../../lib/mock-session");
      const mock = vi.mocked(getSessionOrMock);
      mock.mockResolvedValueOnce(null);

      const { app } = createTestApp();
      const res = await app.request("/decompose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: testProject.id, imageUrl }),
      });

      expect(res.status).toBe(401);
    });
  });

  describe("worker dispatch (decompose operation)", () => {
    /**
     * Drive the runner directly against a queued+claimed decompose task.
     *
     * Mirrors the `image_generate` upscale/bg-remove worker contract: the
     * route enqueues, then the worker claims (status -> 'running') and the
     * runner consumes a ClaimedTaskExecutionPayload. We bypass the queue +
     * claim step here because the route + claim path is covered by other
     * suites — this exercise is about the runner's decompose branch.
     */
    async function seedClaimedDecomposeTask(opts: {
      userId: string;
      projectId: string;
    }): Promise<ClaimedTaskExecutionPayload> {
      const db = getDb();
      const taskId = randomUUID();
      await db.insert(generationTasks).values({
        id: taskId,
        projectId: opts.projectId,
        userId: opts.userId,
        type: "image_generate",
        status: "running",
        priority: 0,
        requestPayload: {
          operation: "decompose",
          payload: { projectId: opts.projectId, imageUrl },
        },
        provider: "apimart",
        providerModel: "seedream-5-pro",
        creditsReserved: 8,
        creditsReservationStatus: "reserved",
        attemptCount: 1,
        startedAt: new Date(),
        heartbeatAt: new Date(),
      });
      return {
        id: taskId,
        projectId: opts.projectId,
        userId: opts.userId,
        status: "running",
        type: "image_generate",
        provider: "apimart",
        providerModel: "seedream-5-pro",
        providerTaskId: null,
        creditsReserved: 8,
        requestPayload: {
          operation: "decompose",
          payload: { projectId: opts.projectId, imageUrl },
        },
        attemptCount: 1,
      };
    }

    it("worker dispatch produces N aiImages rows and propagates layerMetadata", async () => {
      const db = getDb();
      const { aiService, r2Service } = createMockServices();
      // 1 background + 2 subjects so we exercise multi-layer handling.
      aiService.setDecomposeResult({
        layers: [
          {
            type: "background",
            imageData: Buffer.from("mock-bg-bytes"),
            mimeType: "image/png",
            index: 0,
            bbox: { x: 0, y: 0, w: 1, h: 1 },
          },
          {
            type: "subject",
            imageData: Buffer.from("mock-subject-1-bytes"),
            mimeType: "image/png",
            index: 1,
            bbox: { x: 0.1, y: 0.1, w: 0.4, h: 0.4 },
          },
          {
            type: "subject",
            imageData: Buffer.from("mock-subject-2-bytes"),
            mimeType: "image/png",
            index: 2,
            bbox: { x: 0.5, y: 0.5, w: 0.4, h: 0.4 },
          },
        ],
        totalDurationMs: 12_345,
      });

      const claimed = await seedClaimedDecomposeTask({
        userId: testUser.id,
        projectId: testProject.id,
      });

      const beforeCount = await db
        .select()
        .from(aiImages)
        .where(eq(aiImages.projectId, testProject.id));

      const runner = createFalTaskRunner({
        aiService,
        r2Service,
        providerConcurrency: { fal: 1, apimart: 1 },
      });

      const result = await runner(claimed);
      expect(result).toEqual({ status: "succeeded" });

      // Provider was called exactly once with the route-supplied imageUrl.
      expect(aiService.getDecomposeCalls()).toHaveLength(1);
      expect(aiService.getDecomposeCalls()[0]).toMatchObject({ imageUrl, mode: "fast" });
      // R2 received one upload per layer.
      expect(r2Service.getUploadCalls()).toHaveLength(3);

      // Final task row is succeeded with 3 results carrying layerMetadata.
      const [finalTask] = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, claimed.id));
      expect(finalTask.status).toBe("succeeded");
      expect(finalTask.creditsReservationStatus).toBe("consumed");

      const taskResults = finalTask.results;
      expect(taskResults).toHaveLength(3);
      expect(taskResults?.[0]?.layerMetadata?.layerType).toBe("background");
      expect(taskResults?.[0]?.layerMetadata?.layerIndex).toBe(0);
      expect(taskResults?.[0]?.layerMetadata?.decompositionStrategy).toBe("seedream-layerize");
      expect(taskResults?.[0]?.layerMetadata?.processingMode).toBe("fast");
      expect(taskResults?.[1]?.layerMetadata?.layerType).toBe("subject");
      expect(taskResults?.[1]?.layerMetadata?.layerIndex).toBe(1);
      expect(taskResults?.[2]?.layerMetadata?.layerType).toBe("subject");
      expect(taskResults?.[2]?.layerMetadata?.layerIndex).toBe(2);

      // Three new aiImages rows.
      const afterCount = await db
        .select()
        .from(aiImages)
        .where(eq(aiImages.projectId, testProject.id));
      expect(afterCount.length - beforeCount.length).toBe(3);
    });

    it("propagates DECOMPOSE_NO_SUBJECT when pipeline returns 0 layers", async () => {
      const db = getDb();
      const { aiService, r2Service } = createMockServices();
      aiService.setDecomposeResult({ layers: [], totalDurationMs: 1_000 });

      const claimed = await seedClaimedDecomposeTask({
        userId: testUser.id,
        projectId: testProject.id,
      });

      const runner = createFalTaskRunner({
        aiService,
        r2Service,
        providerConcurrency: { fal: 1, apimart: 1 },
      });

      const result = await runner(claimed);
      expect(result).toEqual({
        status: "failed",
        errorCode: "DECOMPOSE_NO_SUBJECT",
        errorMessage: "Layer decomposition provider returned no layers",
      });

      const [finalTask] = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, claimed.id));
      expect(finalTask.status).toBe("failed");
      expect(finalTask.errorCode).toBe("DECOMPOSE_NO_SUBJECT");
      expect(finalTask.creditsReservationStatus).toBe("refunded");

      // No layers => no R2 uploads.
      expect(r2Service.getUploadCalls()).toHaveLength(0);
    });
  });
});
