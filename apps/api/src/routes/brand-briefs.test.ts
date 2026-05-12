import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import type { BrandBrief } from "@repo/shared";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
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

const storageDir = resolve(import.meta.dirname, "../../.local/brand-briefs");

type BrandBriefJson = {
  success: true;
  data: { exists: boolean; brief: BrandBrief | null };
};

function createTestApp() {
  const app = new Hono();
  app.route("/brand-briefs", brandBriefsRoute);
  return app;
}

function makeBrief(projectId: string, status: "draft" | "ready" = "draft") {
  return {
    version: 1,
    projectId,
    status,
    identity: {
      name: "Luma Skin",
      positioning: "Premium clinical skincare",
      audience: "Young professional women",
    },
    visualDirection: {
      keywords: ["premium", "clean"],
      styleSummary: "Warm off-white, restrained, clinical",
      primaryColors: [{ name: "Warm white", hex: "#F8F5EF", usage: "background" }],
      secondaryColors: [{ name: "Sage", hex: "#9EB7AA", usage: "accent" }],
      typography: {
        fontFamilies: ["Inter"],
        personality: "Modern sans-serif",
        hierarchyNotes: "Calm, medium weight headings",
      },
    },
    references: [
      {
        id: "ref-logo",
        type: "logo",
        url: "https://img.berryon.art/projects/demo/logo.png",
        note: "Logo reference",
        useAsGenerationReference: true,
      },
    ],
    constraints: {
      mustUse: ["clean composition"],
      avoid: ["cheap e-commerce look", "neon"],
    },
    agentSummary: {
      promptPrefix:
        "Brand context: premium clinical skincare, warm off-white, restrained black type.",
      referenceStrategy: "Use logo for identity and product image for material.",
      updatedAt: "2026-05-12T00:00:00.000Z",
    },
  };
}

describe("brand brief routes", () => {
  let projectId: string;

  beforeEach(async () => {
    await cleanupDatabase();
    await rm(storageDir, { recursive: true, force: true });
    await createTestUser({ id: "test-user-id" });
    const project = await createTestProject("test-user-id");
    projectId = project.id;
  });

  it("returns 401 when unauthenticated", async () => {
    const { getSessionOrMock } = await import("../lib/mock-session");
    (getSessionOrMock as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);

    const app = createTestApp();
    const res = await app.request("/brand-briefs/get", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId }),
    });

    expect(res.status).toBe(401);
  });

  it("returns 404 for missing project", async () => {
    const app = createTestApp();
    const res = await app.request("/brand-briefs/get", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: "00000000-0000-0000-0000-000000000000" }),
    });

    expect(res.status).toBe(404);
  });

  it("returns 403 for another user's project", async () => {
    await createTestUser({ id: "other-user-id" });
    const otherProject = await createTestProject("other-user-id");

    const app = createTestApp();
    const res = await app.request("/brand-briefs/get", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: otherProject.id }),
    });

    expect(res.status).toBe(403);
  });

  it("returns empty state when no file exists", async () => {
    const app = createTestApp();
    const res = await app.request("/brand-briefs/get", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId }),
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as BrandBriefJson;
    expect(json.success).toBe(true);
    expect(json.data).toEqual({ exists: false, brief: null });
  });

  it("saves and reads a draft brief", async () => {
    const app = createTestApp();
    const brief = makeBrief(projectId, "draft");

    const save = await app.request("/brand-briefs/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, brief }),
    });
    expect(save.status).toBe(200);

    const get = await app.request("/brand-briefs/get", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId }),
    });
    const json = (await get.json()) as BrandBriefJson;
    expect(json.data.exists).toBe(true);
    expect(json.data.brief).not.toBeNull();
    if (!json.data.brief) return;
    expect(json.data.brief.status).toBe("draft");
    expect(json.data.brief.identity.name).toBe("Luma Skin");
  });

  it("saves and reads a ready brief", async () => {
    const app = createTestApp();
    const brief = makeBrief(projectId, "ready");

    const save = await app.request("/brand-briefs/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, brief }),
    });
    expect(save.status).toBe(200);

    const json = (await save.json()) as BrandBriefJson;
    expect(json.data.brief).not.toBeNull();
    if (!json.data.brief) return;
    expect(json.data.brief.status).toBe("ready");
  });

  it("rejects invalid hex colors", async () => {
    const app = createTestApp();
    const brief = makeBrief(projectId, "ready");
    brief.visualDirection.primaryColors[0].hex = "white";

    const res = await app.request("/brand-briefs/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, brief }),
    });

    expect(res.status).toBe(400);
  });
});
