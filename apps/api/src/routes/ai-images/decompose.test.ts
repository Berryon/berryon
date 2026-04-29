/**
 * AI Image Decompose Route Tests
 * Tests for POST /api/ai-images/decompose endpoint
 */

import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiUsageHistory, user } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { MockGeminiAIService, type MockR2Service, createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: { id: "test-user-id", name: "Test User", email: "test@example.com" },
    session: { id: "test-session-id" },
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

import decomposeRoute from "./decompose";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyJson = any;

function createTestApp(overrides?: {
  aiService?: MockGeminiAIService;
  r2Service?: MockR2Service;
}) {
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
const TODAY_LOCAL = new Date().toISOString().slice(0, 10);

describe("AI Image Decompose Route", () => {
  let testUser: { id: string; credits: number };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    testUser = await createTestUser({
      id: "test-user-id",
      credits: 1000,
      dailyGrantedAt: TODAY_LOCAL,
    });
    testProject = await createTestProject(testUser.id);
  });

  it("decomposes an image successfully", async () => {
    const { app, aiService, r2Service } = createTestApp();

    const res = await app.request("/decompose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: testProject.id, imageUrl }),
    });

    expect(res.status).toBe(201);
    const json: AnyJson = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.layers).toHaveLength(2);
    expect(json.data.layers[0].type).toBe("background");
    expect(json.data.layers[1].type).toBe("subject");
    expect(json.data.creditsUsed).toBe(8);
    expect(json.data.creditsRemaining).toBe(992);

    expect(aiService.getDecomposeCalls()).toHaveLength(1);
    expect(aiService.getDecomposeCalls()[0].imageUrl).toBe(imageUrl);
    // Background + 1 subject -> 2 R2 uploads.
    expect(r2Service.getUploadCalls()).toHaveLength(2);
  });

  it("rejects non-CDN imageUrl with INVALID_IMAGE_URL", async () => {
    const { app } = createTestApp();

    const res = await app.request("/decompose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        imageUrl: "https://evil.example.com/abuse.png",
      }),
    });

    expect(res.status).toBe(400);
    const json: AnyJson = await res.json();
    expect(json.error.code).toBe("INVALID_IMAGE_URL");
  });

  it("deducts credits from the user", async () => {
    const { app } = createTestApp();
    await app.request("/decompose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: testProject.id, imageUrl }),
    });
    const db = getDb();
    const [u] = await db.select().from(user).where(eq(user.id, testUser.id));
    expect(u.credits).toBe(992);
  });

  it("rejects with 402 when insufficient credits", async () => {
    await cleanupDatabase();
    const poor = await createTestUser({ id: "test-user-id", credits: 1 });
    const project = await createTestProject(poor.id);
    const { app } = createTestApp();

    const res = await app.request("/decompose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: project.id, imageUrl }),
    });
    expect(res.status).toBe(402);
    const json: AnyJson = await res.json();
    expect(json.error.code).toBe("INSUFFICIENT_CREDITS");
  });

  it("returns 503 when AI service not configured", async () => {
    const aiService = new MockGeminiAIService();
    aiService.setConfigured(false);
    const { app } = createTestApp({ aiService });

    const res = await app.request("/decompose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: testProject.id, imageUrl }),
    });
    expect(res.status).toBe(503);
  });

  it("refunds credits and reports error when decompose fails (generic)", async () => {
    const { aiService } = createMockServices();
    aiService.setFailure(true, "fal network error");
    const { app } = createTestApp({ aiService });

    const res = await app.request("/decompose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: testProject.id, imageUrl }),
    });

    expect(res.status).toBe(500);
    const json: AnyJson = await res.json();
    expect(json.error.code).toBe("DECOMPOSE_FAILED");

    // No deduction on failure.
    const db = getDb();
    const [u] = await db.select().from(user).where(eq(user.id, testUser.id));
    expect(u.credits).toBe(1000);

    // Failure logged
    const history = await db
      .select()
      .from(aiUsageHistory)
      .where(eq(aiUsageHistory.userId, testUser.id));
    expect(history).toHaveLength(1);
    expect(history[0].success).toBe(false);
  });

  it("returns DECOMPOSE_NO_SUBJECT when service throws that error class", async () => {
    const { aiService } = createMockServices();
    const { DecomposeNoSubjectError } = await import("../../lib/decompose");
    aiService.decomposeImage = async () => {
      throw new DecomposeNoSubjectError();
    };
    const { app } = createTestApp({ aiService });

    const res = await app.request("/decompose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: testProject.id, imageUrl }),
    });
    expect(res.status).toBe(400);
    const json: AnyJson = await res.json();
    expect(json.error.code).toBe("DECOMPOSE_NO_SUBJECT");
  });

  it("returns DECOMPOSE_INPAINT_FAILED when Bria fails", async () => {
    const { aiService } = createMockServices();
    const { DecomposeInpaintError } = await import("../../lib/decompose");
    aiService.decomposeImage = async () => {
      throw new DecomposeInpaintError(new Error("bria 502"));
    };
    const { app } = createTestApp({ aiService });

    const res = await app.request("/decompose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: testProject.id, imageUrl }),
    });
    expect(res.status).toBe(502);
    const json: AnyJson = await res.json();
    expect(json.error.code).toBe("DECOMPOSE_INPAINT_FAILED");
  });

  it("reports DECOMPOSE_FAILED when R2 upload fails", async () => {
    const { r2Service } = createMockServices();
    r2Service.setFailure(true, "R2 connection failed");
    const { app } = createTestApp({ r2Service });

    const res = await app.request("/decompose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: testProject.id, imageUrl }),
    });

    expect(res.status).toBe(500);
    const json: AnyJson = await res.json();
    expect(json.error.code).toBe("DECOMPOSE_FAILED");

    // Credits not deducted on R2 failure
    const db = getDb();
    const [u] = await db.select().from(user).where(eq(user.id, testUser.id));
    expect(u.credits).toBe(1000);

    // Failure logged with provider=fal
    const history = await db
      .select()
      .from(aiUsageHistory)
      .where(eq(aiUsageHistory.userId, testUser.id));
    expect(history).toHaveLength(1);
    expect(history[0].success).toBe(false);
    expect(history[0].provider).toBe("replicate");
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
