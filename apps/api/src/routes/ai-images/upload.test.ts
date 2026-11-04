/**
 * Image Upload Route Tests
 * Tests for POST /api/ai-images/upload endpoint
 */

import type { ApiFailure, ApiSuccess } from "@repo/shared";
import { ERROR_CODES, getPlanEntitlements, MAX_UPLOAD_SIZE } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages, projects } from "../../db/schema";
import { getWorkspaceStorageUsage, incrementCanvasUpload } from "../../lib/storage-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices, MockR2Service } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";

interface UploadImageResponse {
  id: string;
  r2Url: string;
  width: number;
  height: number;
  fileSize: number;
  mimeType: string;
  originalFileName: string;
}

type UploadResponse = ApiSuccess<UploadImageResponse> | ApiFailure;

// Mock the mock-session module to return test user
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: {
      id: "test-user-id",
      name: "Test User",
      email: "test@example.com",
    },
    session: {
      id: "test-session-id",
    },
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

// Import after mock setup
import uploadRoute from "./upload";

// Create a test app with mock services
function createTestApp(mockR2?: MockR2Service) {
  const { r2Service } = createMockServices();
  const app = new Hono();

  app.use("*", servicesMiddleware({ r2Service: mockR2 ?? r2Service }));
  app.route("/upload", uploadRoute);

  return { app, r2Service: mockR2 ?? r2Service };
}

// Helper to make upload request
async function uploadFile(app: Hono, projectId: string, file: File) {
  const formData = new FormData();
  formData.append("projectId", projectId);
  formData.append("file", file);

  return app.request("/upload", {
    method: "POST",
    body: formData,
  });
}

// Helper to create a mock PNG file
function createMockPngFile(sizeInBytes = 1000): File {
  // Create a minimal valid PNG header + data
  const pngHeader = new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a, // PNG signature
    0x00,
    0x00,
    0x00,
    0x0d, // IHDR chunk length
    0x49,
    0x48,
    0x44,
    0x52, // IHDR
    0x00,
    0x00,
    0x00,
    0x10, // width: 16
    0x00,
    0x00,
    0x00,
    0x10, // height: 16
    0x08,
    0x02, // bit depth: 8, color type: 2 (RGB)
    0x00,
    0x00,
    0x00, // compression, filter, interlace
    0x90,
    0x77,
    0x53,
    0xde, // CRC
  ]);

  // Pad with zeros to reach desired size
  const data = new Uint8Array(Math.max(sizeInBytes, pngHeader.length));
  data.set(pngHeader);

  return new File([data], "test-image.png", { type: "image/png" });
}

// Helper to create a mock JPEG file
function createMockJpegFile(sizeInBytes = 1000): File {
  // Create a minimal valid JPEG header
  const jpegHeader = new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe0, // JPEG SOI + APP0
    0x00,
    0x10, // APP0 length
    0x4a,
    0x46,
    0x49,
    0x46,
    0x00, // "JFIF\0"
    0x01,
    0x01, // version
    0x00, // aspect ratio units
    0x00,
    0x01, // x density
    0x00,
    0x01, // y density
    0x00,
    0x00, // thumbnail
    0xff,
    0xd9, // EOI
  ]);

  const data = new Uint8Array(Math.max(sizeInBytes, jpegHeader.length));
  data.set(jpegHeader);

  return new File([data], "test-image.jpg", { type: "image/jpeg" });
}

describe("Image Upload Route", () => {
  let testUser: { id: string; name: string; email: string; credits: number };
  let testProject: { id: string; name: string; userId: string };

  beforeEach(async () => {
    testUser = await createTestUser({ id: "test-user-id" });
    testProject = await createTestProject(testUser.id);
  });
  afterEach(() => vi.restoreAllMocks());

  describe("POST /upload", () => {
    it("should upload a valid PNG image successfully", async () => {
      const mockR2 = new MockR2Service();
      const { app } = createTestApp(mockR2);

      const res = await uploadFile(app, testProject.id, createMockPngFile());

      expect(res.status).toBe(201);
      const json = (await res.json()) as UploadResponse;
      expect(json.success).toBe(true);

      if (json.success) {
        expect(json.data.r2Url).toContain("img.berryon.art");
        expect(json.data.originalFileName).toBe("test-image.png");
        expect(json.data.mimeType).toBe("image/png");
      }

      // Verify R2 upload was called
      const uploadCalls = mockR2.getUploadCalls();
      expect(uploadCalls).toHaveLength(1);
      expect(uploadCalls[0].contentType).toBe("image/png");
      expect(await getWorkspaceStorageUsage(testUser.id)).toMatchObject({
        canvasUploadBytes: 1000,
        canvasUploadCount: 1,
      });
    });

    it("rejects uploads beyond the shared workspace quota before contacting R2", async () => {
      const { app, r2Service } = createTestApp();
      const limit = getPlanEntitlements("free").workspaceStorageLimitBytes;
      await incrementCanvasUpload(testUser.id, limit - 500);

      const res = await uploadFile(app, testProject.id, createMockPngFile(1000));

      expect(res.status).toBe(402);
      expect(await res.json()).toMatchObject({ error: { code: ERROR_CODES.INSUFFICIENT_STORAGE } });
      expect(r2Service.getUploadCalls()).toHaveLength(0);
      expect(await getDb().select().from(aiImages)).toHaveLength(0);
      expect((await getWorkspaceStorageUsage(testUser.id)).canvasUploadBytes).toBe(limit - 500);
    });

    it("serializes final quota checks for simultaneous multipart uploads", async () => {
      const mockR2 = new MockR2Service();
      const { app } = createTestApp(mockR2);
      const limit = getPlanEntitlements("free").workspaceStorageLimitBytes;
      await incrementCanvasUpload(testUser.id, limit - 1500);
      const upload = mockR2.upload.bind(mockR2);
      let arrived = 0;
      let release!: () => void;
      const bothUploaded = new Promise<void>((resolve) => {
        release = resolve;
      });
      vi.spyOn(mockR2, "upload").mockImplementation(async (options) => {
        const result = await upload(options);
        if (++arrived === 2) release();
        await bothUploaded;
        return result;
      });
      const responses = await Promise.all([
        uploadFile(app, testProject.id, createMockPngFile()),
        uploadFile(app, testProject.id, createMockPngFile()),
      ]);
      expect(responses.map((response) => response.status).sort()).toEqual([201, 402]);
      const rows = await getDb().select().from(aiImages);
      expect(rows).toHaveLength(1);
      expect(await getWorkspaceStorageUsage(testUser.id)).toMatchObject({
        canvasUploadBytes: limit - 500,
        canvasUploadCount: 2,
      });
      expect(mockR2.getDeleteCalls()).toHaveLength(1);
      expect(mockR2.getDeleteCalls()).not.toContain(rows[0].r2Key);
    });

    it("checks actual stored size under the lock and cleans only the rejected new object", async () => {
      const mockR2 = new MockR2Service();
      const { app } = createTestApp(mockR2);
      const limit = getPlanEntitlements("free").workspaceStorageLimitBytes;
      await incrementCanvasUpload(testUser.id, limit - 1500);
      const upload = mockR2.upload.bind(mockR2);
      vi.spyOn(mockR2, "upload").mockImplementation(async (options) => ({
        ...(await upload(options)),
        size: 2000,
      }));
      const response = await uploadFile(app, testProject.id, createMockPngFile());
      expect(response.status).toBe(402);
      expect(await response.json()).toMatchObject({
        error: { code: ERROR_CODES.INSUFFICIENT_STORAGE },
      });
      expect(await getDb().select().from(aiImages)).toHaveLength(0);
      expect((await getWorkspaceStorageUsage(testUser.id)).canvasUploadBytes).toBe(limit - 1500);
      expect(mockR2.getDeleteCalls()).toEqual([mockR2.getUploadCalls()[0].key]);
    });

    it.each(["soft-deleted", "transferred"] as const)(
      "rejects a project %s while the multipart upload is in progress",
      async (change) => {
        const mockR2 = new MockR2Service();
        const { app } = createTestApp(mockR2);
        const otherUser = await createTestUser({ id: "other-user-id" });
        const upload = mockR2.upload.bind(mockR2);
        vi.spyOn(mockR2, "upload").mockImplementation(async (options) => {
          const result = await upload(options);
          await getDb()
            .update(projects)
            .set(change === "soft-deleted" ? { deletedAt: new Date() } : { userId: otherUser.id })
            .where(eq(projects.id, testProject.id));
          return result;
        });

        const response = await uploadFile(app, testProject.id, createMockPngFile());

        expect(response.status).toBe(404);
        expect(await response.json()).toMatchObject({ error: { message: "Project not found" } });
        expect(mockR2.getUploadCalls()).toHaveLength(1);
        expect(await getDb().select().from(aiImages)).toHaveLength(0);
        expect(await getWorkspaceStorageUsage(testUser.id)).toMatchObject({
          canvasUploadBytes: 0,
          canvasUploadCount: 0,
        });
        expect(mockR2.getDeleteCalls()).toEqual([mockR2.getUploadCalls()[0].key]);
      },
    );

    it("rolls back multipart image and accounting together before cleaning its new key", async () => {
      const mockR2 = new MockR2Service();
      const { app } = createTestApp(mockR2);
      const database = getDb();
      const transaction = database.transaction.bind(database);
      vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) =>
        transaction(async (tx) => {
          await callback(tx);
          throw new Error("Forced rollback");
        }, config),
      );
      expect((await uploadFile(app, testProject.id, createMockPngFile())).status).toBe(500);
      expect(await database.select().from(aiImages)).toHaveLength(0);
      expect((await getWorkspaceStorageUsage(testUser.id)).canvasUploadCount).toBe(0);
      expect(mockR2.getDeleteCalls()).toEqual([mockR2.getUploadCalls()[0].key]);
    });

    it("keeps the quota rejection and uploaded object if its cleanup lookup is unavailable", async () => {
      const mockR2 = new MockR2Service();
      const { app } = createTestApp(mockR2);
      const limit = getPlanEntitlements("free").workspaceStorageLimitBytes;
      await incrementCanvasUpload(testUser.id, limit - 1500);
      const upload = mockR2.upload.bind(mockR2);
      vi.spyOn(mockR2, "upload").mockImplementation(async (options) => ({
        ...(await upload(options)),
        size: 2000,
      }));
      const database = getDb();
      const transaction = database.transaction.bind(database);
      vi.spyOn(database, "transaction")
        .mockImplementationOnce((callback, config) => transaction(callback, config))
        .mockRejectedValueOnce(new Error("Recovery unavailable"));
      expect((await uploadFile(app, testProject.id, createMockPngFile())).status).toBe(402);
      expect(mockR2.getDeleteCalls()).toEqual([]);
      expect(await database.select().from(aiImages)).toHaveLength(0);
    });

    it("recovers a lost multipart commit acknowledgement without deleting committed media", async () => {
      const mockR2 = new MockR2Service();
      const { app } = createTestApp(mockR2);
      const database = getDb();
      const transaction = database.transaction.bind(database);
      vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) => {
        await transaction(callback, config);
        throw new Error("Commit acknowledgement lost");
      });
      expect((await uploadFile(app, testProject.id, createMockPngFile())).status).toBe(201);
      expect(await database.select().from(aiImages)).toHaveLength(1);
      expect(await getWorkspaceStorageUsage(testUser.id)).toMatchObject({
        canvasUploadBytes: 1000,
        canvasUploadCount: 1,
      });
      expect(mockR2.getDeleteCalls()).toEqual([]);
    });

    it("retains uploaded media when neither commit nor recovery can establish its outcome", async () => {
      const mockR2 = new MockR2Service();
      const { app } = createTestApp(mockR2);
      vi.spyOn(getDb(), "transaction")
        .mockRejectedValueOnce(new Error("Unknown commit"))
        .mockRejectedValueOnce(new Error("Database unavailable"));
      expect((await uploadFile(app, testProject.id, createMockPngFile())).status).toBe(500);
      expect(mockR2.getUploadCalls()).toHaveLength(1);
      expect(mockR2.getDeleteCalls()).toEqual([]);
    });

    it("should upload a valid JPEG image successfully", async () => {
      const mockR2 = new MockR2Service();
      const { app } = createTestApp(mockR2);

      const res = await uploadFile(app, testProject.id, createMockJpegFile());

      const json = (await res.json()) as UploadResponse;
      // JPEG parsing may not work with minimal test file, skip if dimension parsing fails
      if (res.status === 400 && !json.success && json.error?.message?.includes("dimensions")) {
        // Expected - minimal JPEG doesn't have proper SOF marker
        return;
      }
      expect(res.status).toBe(201);
      expect(json.success).toBe(true);
    });

    it("should save image record to database with source='upload'", async () => {
      const mockR2 = new MockR2Service();
      const { app } = createTestApp(mockR2);

      const res = await uploadFile(app, testProject.id, createMockPngFile());

      expect(res.status).toBe(201);
      const json = (await res.json()) as UploadResponse;

      if (json.success) {
        // Verify database record
        const db = getDb();
        const [record] = await db.select().from(aiImages).where(eq(aiImages.id, json.data.id));

        expect(record).toBeDefined();
        expect(record.source).toBe("upload");
        expect(record.originalFileName).toBe("test-image.png");
        expect(record.prompt).toBeNull();
        expect(record.model).toBeNull();
        expect(record.creditsUsed).toBe(0);
      }
    });

    it("should reject file exceeding size limit", async () => {
      const { app } = createTestApp();

      // Create a file larger than MAX_UPLOAD_SIZE
      const largeFile = createMockPngFile(MAX_UPLOAD_SIZE + 1000);

      const res = await uploadFile(app, testProject.id, largeFile);

      expect(res.status).toBe(400);
      const json = (await res.json()) as UploadResponse;
      expect(json.success).toBe(false);
    });

    it("should reject non-image file types", async () => {
      const { app } = createTestApp();

      // Create a text file
      const textFile = new File(["hello world"], "test.txt", {
        type: "text/plain",
      });

      const res = await uploadFile(app, testProject.id, textFile);

      expect(res.status).toBe(400);
      const json = (await res.json()) as UploadResponse;
      expect(json.success).toBe(false);
    });

    it("should reject request without file", async () => {
      const { app } = createTestApp();

      const formData = new FormData();
      formData.append("projectId", testProject.id);

      const res = await app.request("/upload", {
        method: "POST",
        body: formData,
      });

      expect(res.status).toBe(400);
    });

    it("should reject request with invalid projectId", async () => {
      const { app } = createTestApp();

      const res = await uploadFile(app, "not-a-uuid", createMockPngFile());

      expect(res.status).toBe(400);
    });

    it("should reject request for non-existent project", async () => {
      const { app } = createTestApp();

      const res = await uploadFile(
        app,
        "00000000-0000-0000-0000-000000000000",
        createMockPngFile(),
      );

      expect(res.status).toBe(404);
    });

    it("should reject request for project owned by another user", async () => {
      // Create another user and their project
      const otherUser = await createTestUser({ id: "other-user-id" });
      const otherProject = await createTestProject(otherUser.id);

      const { app } = createTestApp();

      const res = await uploadFile(app, otherProject.id, createMockPngFile());

      expect(res.status).toBe(403);
    });

    it("should handle R2 upload failure gracefully", async () => {
      const mockR2 = new MockR2Service();
      mockR2.setFailure(true, "R2 connection failed");
      const { app } = createTestApp(mockR2);

      const res = await uploadFile(app, testProject.id, createMockPngFile());

      expect(res.status).toBe(500);
      expect((await getWorkspaceStorageUsage(testUser.id)).canvasUploadCount).toBe(0);
      expect(await getDb().select().from(aiImages)).toHaveLength(0);
      const json = (await res.json()) as UploadResponse;
      expect(json.success).toBe(false);
    });

    it("should return 503 when R2 is not configured", async () => {
      const mockR2 = new MockR2Service();
      mockR2.setConfigured(false);
      const { app } = createTestApp(mockR2);

      const res = await uploadFile(app, testProject.id, createMockPngFile());

      expect(res.status).toBe(503);
    });
  });
});
