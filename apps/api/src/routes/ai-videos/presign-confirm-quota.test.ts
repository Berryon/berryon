import { type ApiFailure, BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages } from "../../db/schema";
import { resetRateLimitStore } from "../../lib/rate-limit";
import { incrementCanvasUpload } from "../../lib/storage-service";
import { servicesMiddleware } from "../../middleware/services";
import { MockR2Service, createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

const FREE_WORKSPACE_LIMIT = BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.free;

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
    await cleanupDatabase();
    const testUser = await createTestUser({ id: "test-user-id" });
    testProject = await createTestProject(testUser.id);
  });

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
});
