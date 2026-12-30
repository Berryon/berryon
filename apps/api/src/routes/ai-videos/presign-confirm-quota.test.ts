import { type ApiFailure, BERRYON_ACCOUNT_LIMITS } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages, userStorageUsage } from "../../db/schema";
import { resetRateLimitStore } from "../../lib/rate-limit";
import { incrementCanvasUpload } from "../../lib/storage-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices, MockR2Service } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";

const FREE_WORKSPACE_LIMIT = BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes;

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: {
      id: "test-user-id",
      name: "Test User",
      email: "test@example.com",
    },
    session: { id: "test-session-id" },
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

import presignRoute from "./presign";

function createTestApp(mockR2: MockR2Service) {
  const { r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ r2Service: mockR2 ?? r2Service }));
  app.route("/presign", presignRoute);
  return app;
}

describe("Presigned Video Upload confirm quota", () => {
  let testProject: { id: string; name: string; userId: string };

  beforeEach(async () => {
    resetRateLimitStore();
    const testUser = await createTestUser({ id: "test-user-id" });
    testProject = await createTestProject(testUser.id);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function confirm(mockR2: MockR2Service, key: string, overrides: Record<string, unknown> = {}) {
    return createTestApp(mockR2).request("/presign/confirm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        key,
        filename: "clip.mp4",
        contentType: "video/mp4",
        fileSize: 100,
        width: 20,
        height: 10,
        duration: 1,
        ...overrides,
      }),
    });
  }

  it("rejects and DELETEs when confirm would exceed workspace quota", async () => {
    await incrementCanvasUpload("test-user-id", FREE_WORKSPACE_LIMIT - 100);
    const mockR2 = new MockR2Service();
    const key = `projects/${testProject.id}/videos/quota.mp4`;
    mockR2.setHeadSize(key, 200);
    const deleteSpy = vi.spyOn(mockR2, "delete");

    const res = await createTestApp(mockR2).request("/presign/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        key,
        filename: "quota.mp4",
        contentType: "video/mp4",
        fileSize: 200,
        width: 100,
        height: 100,
        duration: 5,
      }),
    });

    expect(res.status).toBe(402);
    const json = (await res.json()) as ApiFailure;
    if (!json.success) expect(json.error.code).toBe("INSUFFICIENT_STORAGE");
    expect(deleteSpy).toHaveBeenCalledWith(key);

    const rows = await getDb().select().from(aiImages).where(eq(aiImages.r2Key, key));
    expect(rows).toHaveLength(0);
  });

  it("replays an existing video at full quota without HEAD, oversize cleanup or recounting", async () => {
    const r2 = new MockR2Service();
    const key = `projects/${testProject.id}/videos/replay.mp4`;
    r2.setHeadSize(key, 100);
    const head = vi.spyOn(r2, "headObject");
    const first = await confirm(r2, key);
    expect(first.status).toBe(201);
    const original = await first.json();
    await incrementCanvasUpload("test-user-id", FREE_WORKSPACE_LIMIT - 100);
    const replay = await confirm(r2, key, { fileSize: 1, width: 1, filename: "Changed.mp4" });
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual(original);
    expect(head).toHaveBeenCalledTimes(1);
    expect(r2.getDeleteCalls()).toEqual([]);
    expect(await getDb().select().from(aiImages)).toHaveLength(1);
    const usage = await getDb().query.userStorageUsage.findFirst({
      where: eq(userStorageUsage.userId, "test-user-id"),
    });
    expect(usage).toMatchObject({ canvasUploadBytes: FREE_WORKSPACE_LIMIT, canvasUploadCount: 2 });
  });

  it("counts concurrent confirms of the same key once even when the first fills quota", async () => {
    await incrementCanvasUpload("test-user-id", FREE_WORKSPACE_LIMIT - 100);
    const r2 = new MockR2Service();
    const key = `projects/${testProject.id}/videos/concurrent.mp4`;
    r2.setHeadSize(key, 100);
    const head = vi.spyOn(r2, "headObject");
    const responses = await Promise.all([confirm(r2, key), confirm(r2, key)]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 201]);
    expect(await responses[0].json()).toEqual(await responses[1].json());
    expect(head).toHaveBeenCalledTimes(1);
    expect(r2.getDeleteCalls()).toEqual([]);
    expect(await getDb().select().from(aiImages)).toHaveLength(1);
    const usage = await getDb().query.userStorageUsage.findFirst({
      where: eq(userStorageUsage.userId, "test-user-id"),
    });
    expect(usage).toMatchObject({ canvasUploadBytes: FREE_WORKSPACE_LIMIT, canvasUploadCount: 2 });
  });

  it.each(["owner", "project", "type", "source"])(
    "rejects an existing key with a different %s without deleting it",
    async (mismatch) => {
      const foreign = await createTestUser();
      const otherProject = await createTestProject("test-user-id");
      const r2 = new MockR2Service();
      const key = `projects/${testProject.id}/videos/conflict.mp4`;
      await getDb()
        .insert(aiImages)
        .values({
          userId: mismatch === "owner" ? foreign.id : "test-user-id",
          projectId: mismatch === "project" ? otherProject.id : testProject.id,
          source: mismatch === "source" ? "ai" : "upload",
          mediaType: mismatch === "type" ? "image" : "video",
          r2Key: key,
          r2Url: `https://img.berryon.ai/${key}`,
          width: 20,
          height: 10,
          fileSize: 100,
          mimeType: "video/mp4",
        });
      const head = vi.spyOn(r2, "headObject");
      expect((await confirm(r2, key, { fileSize: 1 })).status).toBe(409);
      expect(head).not.toHaveBeenCalled();
      expect(r2.getDeleteCalls()).toEqual([]);
      expect(await getDb().select().from(aiImages)).toHaveLength(1);
      expect(await getDb().select().from(userStorageUsage)).toHaveLength(0);
    },
  );

  it("rejects a foreign key without storage inspection or cleanup", async () => {
    const r2 = new MockR2Service();
    const head = vi.spyOn(r2, "headObject");
    expect((await confirm(r2, "projects/other-project/videos/foreign.mp4")).status).toBe(403);
    expect(head).not.toHaveBeenCalled();
    expect(r2.getDeleteCalls()).toEqual([]);
  });

  it("does not confirm using HEAD metadata from before an oversize rejection deleted the object", async () => {
    const r2 = new MockR2Service();
    const key = `projects/${testProject.id}/videos/rejected.mp4`;
    let exists = true;
    let entered!: () => void;
    let release!: () => void;
    const firstHead = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let heads = 0;
    vi.spyOn(r2, "headObject").mockImplementation(async () => {
      const result = exists ? { size: 100 } : null;
      if (++heads === 1) {
        entered();
        await gate;
      }
      return result;
    });
    vi.spyOn(r2, "delete").mockImplementation(async () => {
      exists = false;
    });
    const rejected = confirm(r2, key, { fileSize: 1 });
    await firstHead;
    const next = confirm(r2, key);
    release();
    expect((await rejected).status).toBe(400);
    expect((await next).status).toBe(400);
    expect(await getDb().select().from(aiImages)).toHaveLength(0);
    expect(await getDb().select().from(userStorageUsage)).toHaveLength(0);
  });

  it("does not let a retry confirm an object whose rejection cleanup is still running", async () => {
    const r2 = new MockR2Service();
    const key = `projects/${testProject.id}/videos/cleanup.mp4`;
    let exists = true;
    let deleting!: () => void;
    let release!: () => void;
    const deleteStarted = new Promise<void>((resolve) => {
      deleting = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.spyOn(r2, "headObject").mockImplementation(async () => (exists ? { size: 100 } : null));
    vi.spyOn(r2, "delete").mockImplementation(async () => {
      deleting();
      await gate;
      exists = false;
    });
    const rejected = confirm(r2, key, { fileSize: 1 });
    await deleteStarted;
    const retry = confirm(r2, key);
    await Promise.race([retry, new Promise((resolve) => setTimeout(resolve, 300))]);
    release();
    expect((await rejected).status).toBe(400);
    expect((await retry).status).toBe(400);
    expect(await getDb().select().from(aiImages)).toHaveLength(0);
  });

  it("rolls back video and usage together without deleting the retryable object", async () => {
    const r2 = new MockR2Service();
    const key = `projects/${testProject.id}/videos/rollback.mp4`;
    r2.setHeadSize(key, 100);
    const database = getDb();
    const transaction = database.transaction.bind(database);
    vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) =>
      transaction(async (tx) => {
        await callback(tx);
        throw new Error("Forced rollback");
      }, config),
    );
    expect((await confirm(r2, key)).status).toBe(500);
    expect(await getDb().select().from(aiImages)).toHaveLength(0);
    expect(await getDb().select().from(userStorageUsage)).toHaveLength(0);
    expect(r2.getDeleteCalls()).toEqual([]);
    expect((await confirm(r2, key)).status).toBe(201);
    const usage = await getDb().query.userStorageUsage.findFirst({
      where: eq(userStorageUsage.userId, "test-user-id"),
    });
    expect(usage).toMatchObject({ canvasUploadBytes: 100, canvasUploadCount: 1 });
  });
});
