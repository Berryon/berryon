import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { exploreWorks } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { MockR2Service } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { seedExploreCategory, seedExploreWork, seedImageTask } from "./explore-test-helpers";

let currentSessionUserId: string | null = null;
let exploreRoute = new Hono();
let r2Service = new MockR2Service();

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockImplementation(async () => {
    if (!currentSessionUserId) {
      return null;
    }

    return {
      user: {
        id: currentSessionUserId,
        name: "Test User",
        email: `${currentSessionUserId}@example.com`,
      },
      session: { id: `test-session-${currentSessionUserId}` },
    };
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

function createTestApp() {
  const app = new Hono();
  app.use("*", servicesMiddleware({ r2Service }));
  app.route("/api/explore", exploreRoute);
  return app;
}

async function loadExploreRoute() {
  const routeModule = (await import("./index")) as { default: typeof exploreRoute };
  exploreRoute = routeModule.default;
}

describe("explore category routes", () => {
  beforeAll(async () => {
    await loadExploreRoute();
  });

  beforeEach(async () => {
    currentSessionUserId = null;
    r2Service = new MockR2Service();
    await cleanupDatabase();
  });

  it("lists active public explorer categories ordered by sort order", async () => {
    await seedExploreCategory({
      slug: "paid-ad-creative",
      labelZh: "付费广告素材",
      labelEn: "Paid Ad Creatives",
      sortOrder: 30,
    });
    await seedExploreCategory({
      slug: "brand-visuals",
      labelZh: "品牌与视觉系统",
      labelEn: "Brand & Visual Systems",
      sortOrder: 10,
    });
    await seedExploreCategory({
      slug: "inactive-category",
      labelZh: "隐藏分类",
      labelEn: "Hidden Category",
      sortOrder: 20,
      isActive: false,
    });

    const res = await createTestApp().request("/api/explore/categories", { method: "POST" });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.categories.map((category: any) => category.slug)).toEqual([
      "brand-visuals",
      "paid-ad-creative",
    ]);
    expect(json.data.categories[0]).toMatchObject({
      slug: "brand-visuals",
      labelZh: "品牌与视觉系统",
      labelEn: "Brand & Visual Systems",
      isActive: true,
    });
  });

  it("filters public explore works by public category without replacing internal category", async () => {
    await seedExploreCategory({ slug: "brand-visuals", sortOrder: 10 });
    await seedExploreCategory({ slug: "paid-ad-creative", sortOrder: 20 });
    const user = await createTestUser({ credits: 1000 });
    const project = await createTestProject(user.id);
    const brandWork = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      title: "Brand visual",
      category: "showcase",
      publicCategorySlug: "brand-visuals",
    });
    const adWork = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      title: "Ad visual",
      category: "showcase",
      publicCategorySlug: "paid-ad-creative",
    });

    const filteredRes = await createTestApp().request("/api/explore/list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        size: 20,
        category: "showcase",
        publicCategorySlug: "brand-visuals",
      }),
    });

    expect(filteredRes.status).toBe(200);
    const filteredJson: any = await filteredRes.json();
    expect(filteredJson.data.works).toHaveLength(1);
    expect(filteredJson.data.works[0]).toMatchObject({
      id: brandWork.workId,
      category: "showcase",
      publicCategorySlug: "brand-visuals",
    });
    expect(filteredJson.data.works.some((work: any) => work.id === adWork.workId)).toBe(false);

    const internalFilterRes = await createTestApp().request("/api/explore/list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ size: 20, category: "showcase" }),
    });
    const internalFilterJson: any = await internalFilterRes.json();
    expect(internalFilterJson.data.works).toHaveLength(2);
  });

  it("publishes selected task results with a valid public category", async () => {
    currentSessionUserId = `explore-category-publish-${randomUUID()}`;
    await seedExploreCategory({ slug: "ecommerce-product", sortOrder: 10 });
    const user = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedImageTask({ userId: user.id, projectId: project.id });

    const res = await createTestApp().request("/api/explore/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: project.id,
        title: "Categorized Explore Work",
        category: "showcase",
        publicCategorySlug: "ecommerce-product",
        selectedAssets: [{ taskId: seeded.taskId, mediaId: seeded.mediaId }],
      }),
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    expect(json.data.work).toMatchObject({
      title: "Categorized Explore Work",
      category: "showcase",
      publicCategorySlug: "ecommerce-product",
    });

    const [work] = await getDb()
      .select()
      .from(exploreWorks)
      .where(eq(exploreWorks.id, json.data.work.id));
    expect(work.publicCategorySlug).toBe("ecommerce-product");
  });

  it("rejects unknown or inactive public categories when publishing", async () => {
    currentSessionUserId = `explore-invalid-category-${randomUUID()}`;
    await seedExploreCategory({
      slug: "inactive-category",
      sortOrder: 10,
      isActive: false,
    });
    const user = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedImageTask({ userId: user.id, projectId: project.id });
    const app = createTestApp();

    for (const publicCategorySlug of ["missing-category", "inactive-category"]) {
      const res = await app.request("/api/explore/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          title: `Reject ${publicCategorySlug}`,
          publicCategorySlug,
          selectedAssets: [{ taskId: seeded.taskId, mediaId: seeded.mediaId }],
        }),
      });

      expect(res.status).toBe(400);
      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("BAD_REQUEST");
    }

    const works = await getDb().select().from(exploreWorks);
    expect(works).toHaveLength(0);
  });
});
