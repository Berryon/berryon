import { type BrandFontId, type BrandKitContent, brandKitContentSchema } from "@repo/shared";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bindBrandKit, createBrandKit, readBrandBrief } from "../lib/brand-brief-store";
import { cleanupDatabase, createTestProject, createTestUser } from "../test/setup";
import brandBriefsRoute from "./brand-briefs";

vi.mock("../lib/mock-session", () => ({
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
}));

function createTestApp() {
  const app = new Hono();
  app.route("/brand-briefs", brandBriefsRoute);
  return app;
}

function post(app: Hono, path: string, body: unknown) {
  return app.request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeContent(name = "Luma Skin", primaryFontId: BrandFontId = "inter"): BrandKitContent {
  return brandKitContentSchema.parse({
    version: 1,
    status: "ready",
    identity: {
      name,
      positioning: "Premium clinical skincare",
      audience: "Young professional women",
    },
    visualDirection: {
      keywords: ["premium", "clean"],
      styleSummary: "Warm off-white, restrained, clinical",
      primaryColors: [{ name: "Warm white", hex: "#F8F5EF" }],
      secondaryColors: [{ name: "Sage", hex: "#9EB7AA" }],
      typography: {
        primaryFontId,
        personality: "Modern sans-serif",
      },
    },
    references: [],
    constraints: {
      mustUse: ["clean composition"],
      avoid: ["neon"],
    },
    agentSummary: {
      promptPrefix: "Premium clinical skincare.",
      referenceStrategy: "",
      updatedAt: "2026-05-12T00:00:00.000Z",
    },
  });
}

describe("Brand Kit management routes", () => {
  let projectId: string;

  beforeEach(async () => {
    await cleanupDatabase();
    await createTestUser({ id: "test-user-id" });
    projectId = (await createTestProject("test-user-id")).id;
  });

  it("creates, gets, updates, and lists a Brand Kit", async () => {
    const app = createTestApp();
    const createdResponse = await post(app, "/brand-briefs/create-kit", {
      content: makeContent(),
    });
    expect(createdResponse.status).toBe(200);
    const created = (await createdResponse.json()) as {
      data: { brandKit: { id: string; name: string; projectCount: number } };
    };
    const brandKitId = created.data.brandKit.id;
    expect(created.data.brandKit).toMatchObject({ name: "Luma Skin", projectCount: 0 });

    const fetched = await post(app, "/brand-briefs/get-kit", { brandKitId });
    expect(fetched.status).toBe(200);
    expect(await fetched.json()).toMatchObject({
      data: {
        brandKit: {
          id: brandKitId,
          content: { visualDirection: { typography: { primaryFontId: "inter" } } },
        },
      },
    });

    await bindBrandKit(projectId, brandKitId, "test-user-id");
    const updated = await post(app, "/brand-briefs/update-kit", {
      brandKitId,
      content: makeContent("Luma Studio", "manrope"),
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({
      data: { brandKit: { name: "Luma Studio", projectCount: 1 } },
    });

    const listed = await post(app, "/brand-briefs/list", {});
    expect(await listed.json()).toMatchObject({
      data: {
        brandKits: [
          {
            id: brandKitId,
            name: "Luma Studio",
            primaryFontId: "manrope",
            projectCount: 1,
          },
        ],
      },
    });
  });

  it("unbinds a Brand Kit from an owned project", async () => {
    const app = createTestApp();
    const kit = await createBrandKit(makeContent(), "test-user-id");
    await bindBrandKit(projectId, kit.id, "test-user-id");

    const response = await post(app, "/brand-briefs/unbind-project", { projectId });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { unbound: true } });
    expect(await readBrandBrief(projectId)).toBeNull();
    const fetched = await post(app, "/brand-briefs/get-kit", { brandKitId: kit.id });
    expect(await fetched.json()).toMatchObject({ data: { brandKit: { projectCount: 0 } } });
  });

  it("deletes an owned Brand Kit and clears bindings through the foreign key", async () => {
    const app = createTestApp();
    const kit = await createBrandKit(makeContent(), "test-user-id");
    await bindBrandKit(projectId, kit.id, "test-user-id");

    const response = await post(app, "/brand-briefs/delete-kit", { brandKitId: kit.id });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: { deleted: true, projectCount: 1 },
    });
    expect(await readBrandBrief(projectId)).toBeNull();
    expect((await post(app, "/brand-briefs/get-kit", { brandKitId: kit.id })).status).toBe(404);
  });

  it("hides foreign Brand Kits and refuses to unbind foreign projects", async () => {
    await createTestUser({ id: "other-user-id" });
    const otherProject = await createTestProject("other-user-id");
    const foreignKit = await createBrandKit(makeContent("Other Brand"), "other-user-id");
    await bindBrandKit(otherProject.id, foreignKit.id, "other-user-id");
    const app = createTestApp();

    expect((await post(app, "/brand-briefs/get-kit", { brandKitId: foreignKit.id })).status).toBe(
      404,
    );
    expect(
      (
        await post(app, "/brand-briefs/update-kit", {
          brandKitId: foreignKit.id,
          content: makeContent("Stolen Brand"),
        })
      ).status,
    ).toBe(404);
    expect(
      (await post(app, "/brand-briefs/delete-kit", { brandKitId: foreignKit.id })).status,
    ).toBe(404);
    expect(
      (await post(app, "/brand-briefs/unbind-project", { projectId: otherProject.id })).status,
    ).toBe(403);
    expect((await readBrandBrief(otherProject.id))?.brandKitId).toBe(foreignKit.id);
  });
});
