import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../db";
import { exploreWorks, generationTasks } from "../db/schema";
import { servicesMiddleware } from "../middleware/services";
import { createMockServices } from "../test/mocks";
import { createTestProject, createTestUser } from "../test/setup";
import adminShowcaseRoute from "./admin-showcase";
import {
  seedExploreCategory,
  seedExploreWork,
  seedImageTask,
} from "./explore/explore-test-helpers";

let currentSession: {
  id: string;
  email: string;
  name?: string;
} | null = null;

vi.mock("../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockImplementation(async () => {
    if (!currentSession) {
      return null;
    }

    return {
      user: {
        id: currentSession.id,
        email: currentSession.email,
        emailVerified: true,
        name: currentSession.name ?? "Admin User",
      },
      session: { id: `test-session-${currentSession.id}` },
    };
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

function createTestApp() {
  const services = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware(services));
  app.route("/api/admin/showcase", adminShowcaseRoute);
  return { app, services };
}

describe("admin showcase routes", () => {
  beforeEach(() => {
    currentSession = null;
    process.env.ADMIN_EMAILS = "admin@example.com";
  });

  it("requires ADMIN_EMAILS admin access", async () => {
    const user = await createTestUser({ email: "member@example.com" });
    const project = await createTestProject(user.id);
    currentSession = { id: user.id, email: user.email };

    const { app } = createTestApp();
    const res = await app.request("/api/admin/showcase/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: project.id,
        prompt: "a practical store poster",
      }),
    });

    expect(res.status).toBe(403);
    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("FORBIDDEN");
  });

  it("submits an admin showcase generation task as a UI task", async () => {
    const user = await createTestUser({
      id: `admin-submit-${randomUUID()}`,
      email: "admin@example.com",
      credits: 1000,
    });
    const project = await createTestProject(user.id);
    currentSession = { id: user.id, email: user.email };

    const { app } = createTestApp();
    const res = await app.request("/api/admin/showcase/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: project.id,
        prompt: "premium product hero for a new ceramic coffee cup",
        aspectRatio: "4:3",
        imageSize: "1K",
        model: "nano-banana-2",
        numberOfImages: 1,
      }),
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.task).toMatchObject({
      projectId: project.id,
      userId: user.id,
      status: "queued",
      source: "ui",
    });

    const [storedTask] = await getDb()
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, json.data.task.id));
    expect(storedTask).toMatchObject({
      projectId: project.id,
      userId: user.id,
      source: "ui",
      providerModel: "nano-banana-2",
    });
    expect(storedTask.requestPayload).toMatchObject({
      operation: "generate",
      payload: {
        prompt: "premium product hero for a new ceramic coffee cup",
        projectId: project.id,
      },
    });
  });

  it("stores the fixed four-output contract for Midjourney showcase tasks", async () => {
    const user = await createTestUser({
      id: `admin-midjourney-${randomUUID()}`,
      email: "admin@example.com",
      credits: 1000,
    });
    const project = await createTestProject(user.id);
    currentSession = { id: user.id, email: user.email };

    const { app } = createTestApp();
    const res = await app.request("/api/admin/showcase/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: project.id,
        prompt: "editorial campaign",
        aspectRatio: "4:5",
        imageSize: "1K",
        model: "midjourney-v8.2",
        numberOfImages: 4,
        midjourneyOptions: { raw: true, referenceStrength: 1 },
      }),
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    const [storedTask] = await getDb()
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, json.data.task.id));
    expect(storedTask.requestPayload).toMatchObject({
      operation: "generate",
      payload: {
        numberOfImages: 4,
        midjourneyOptions: { raw: true, referenceStrength: 1 },
      },
    });
  });

  it("publishes a succeeded task to the internal showcase category without selectedAssets input", async () => {
    await seedExploreCategory({ slug: "ecommerce-product", sortOrder: 10 });
    const user = await createTestUser({
      id: `admin-publish-${randomUUID()}`,
      email: "admin@example.com",
      credits: 1000,
    });
    const project = await createTestProject(user.id);
    const seeded = await seedImageTask({ userId: user.id, projectId: project.id });
    currentSession = { id: user.id, email: user.email };

    const { app, services } = createTestApp();
    const copySpy = vi.spyOn(services.r2Service, "copyObject");
    const res = await app.request("/api/admin/showcase/publish-task", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        taskId: seeded.taskId,
        title: "One product hero that explains the selling point",
        description: "A showcase-ready ecommerce product visual.",
        publicCategorySlug: "ecommerce-product",
        tags: ["ecommerce", "product-hero"],
        assetTitles: ["Hero frame"],
      }),
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.work).toMatchObject({
      title: "One product hero that explains the selling point",
      description: "A showcase-ready ecommerce product visual.",
      category: "showcase",
      publicCategorySlug: "ecommerce-product",
      tags: ["ecommerce", "product-hero"],
      promptVisibility: "public",
      referencesVisibility: "hidden",
      remixAllowed: true,
      mediaCount: 1,
    });
    expect(json.data.work.assets[0]).toMatchObject({
      generationTaskId: seeded.taskId,
      mediaId: seeded.mediaId,
      title: "Hero frame",
    });
    expect(copySpy).toHaveBeenCalledWith(
      seeded.r2Key,
      expect.stringMatching(/^explore\/.+\/assets\/.+\.png$/),
    );

    const [storedWork] = await getDb()
      .select()
      .from(exploreWorks)
      .where(eq(exploreWorks.id, json.data.work.id));
    expect(storedWork).toMatchObject({
      category: "showcase",
      publicCategorySlug: "ecommerce-product",
    });
  });

  it("forces the internal showcase category when publishing a task", async () => {
    const user = await createTestUser({
      id: `admin-category-${randomUUID()}`,
      email: "admin@example.com",
      credits: 1000,
    });
    const project = await createTestProject(user.id);
    const seeded = await seedImageTask({ userId: user.id, projectId: project.id });
    currentSession = { id: user.id, email: user.email };

    const { app } = createTestApp();
    const res = await app.request("/api/admin/showcase/publish-task", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        taskId: seeded.taskId,
        title: "One product hero that explains the selling point",
        category: "community",
      }),
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.work.category).toBe("showcase");
  });

  it("only lets an admin hide a showcase work without deleting it", async () => {
    const member = await createTestUser({ email: `member-${randomUUID()}@example.com` });
    const project = await createTestProject(member.id);
    const seeded = await seedExploreWork({
      userId: member.id,
      projectId: project.id,
      category: "showcase",
    });
    const admin = await createTestUser({
      id: `admin-hide-${randomUUID()}`,
      email: "admin@example.com",
    });
    const { app } = createTestApp();

    currentSession = { id: member.id, email: member.email };
    const forbidden = await app.request("/api/admin/showcase/hide", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId }),
    });
    expect(forbidden.status).toBe(403);

    currentSession = { id: admin.id, email: admin.email };
    const hidden = await app.request("/api/admin/showcase/hide", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId }),
    });
    expect(hidden.status).toBe(200);

    const [storedWork] = await getDb()
      .select()
      .from(exploreWorks)
      .where(eq(exploreWorks.id, seeded.workId));
    expect(storedWork).toMatchObject({ isPublic: false, deletedAt: null });
  });

  it("rejects invalid public categories when publishing a showcase task", async () => {
    await seedExploreCategory({ slug: "inactive-category", sortOrder: 10, isActive: false });
    const user = await createTestUser({
      id: `admin-invalid-category-${randomUUID()}`,
      email: "admin@example.com",
      credits: 1000,
    });
    const project = await createTestProject(user.id);
    const seeded = await seedImageTask({ userId: user.id, projectId: project.id });
    currentSession = { id: user.id, email: user.email };
    const { app } = createTestApp();

    for (const publicCategorySlug of ["missing-category", "inactive-category"]) {
      const res = await app.request("/api/admin/showcase/publish-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: seeded.taskId,
          title: `Reject ${publicCategorySlug}`,
          publicCategorySlug,
        }),
      });

      expect(res.status).toBe(400);
      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("BAD_REQUEST");
    }
  });

  it("refuses to publish an unfinished showcase task", async () => {
    const user = await createTestUser({
      id: `admin-running-${randomUUID()}`,
      email: "admin@example.com",
      credits: 1000,
    });
    const project = await createTestProject(user.id);
    const seeded = await seedImageTask({
      userId: user.id,
      projectId: project.id,
      status: "running",
    });
    currentSession = { id: user.id, email: user.email };

    const { app } = createTestApp();
    const res = await app.request("/api/admin/showcase/publish-task", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        taskId: seeded.taskId,
        title: "Should not publish yet",
      }),
    });

    expect(res.status).toBe(400);
    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("BAD_REQUEST");
  });
});
