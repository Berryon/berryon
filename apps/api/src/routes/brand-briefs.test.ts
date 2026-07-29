import { type BrandBrief, brandBriefSchema } from "@repo/shared";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { writeBrandBrief } from "../lib/brand-brief-store";
import { resetRateLimitStore } from "../lib/rate-limit";
import { cleanupDatabase, createTestProject, createTestUser } from "../test/setup";
import brandBriefsRoute from "./brand-briefs";

const parserMocks = vi.hoisted(() => ({
  parseBrandManualBytes: vi.fn(),
}));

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

vi.mock("../lib/brand-kit-pdf-parser", () => ({
  MAX_BRAND_MANUAL_BYTES: 50 * 1024 * 1024,
  parseBrandManualBytes: parserMocks.parseBrandManualBytes,
}));

type BrandBriefJson = {
  success: true;
  data: { exists: boolean; brief: BrandBrief | null };
};

type BrandKitListJson = {
  success: true;
  data: { brandKits: Array<{ id: string; name: string; projectCount: number }> };
};

function createTestApp() {
  const app = new Hono();
  app.route("/brand-briefs", brandBriefsRoute);
  return app;
}

function makeManualForm(projectId?: string) {
  const form = new FormData();
  if (projectId) form.append("projectId", projectId);
  form.append("locale", "en");
  form.append("file", new File(["%PDF-test"], "brand-manual.pdf", { type: "application/pdf" }));
  return form;
}

function makeBrief(projectId: string, status: "draft" | "ready" = "draft"): BrandBrief {
  return brandBriefSchema.parse({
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
        primaryFontId: "inter",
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
  });
}

describe("brand brief routes", () => {
  let projectId: string;

  beforeEach(async () => {
    parserMocks.parseBrandManualBytes.mockReset();
    resetRateLimitStore();
    await cleanupDatabase();
    await createTestUser({ id: "test-user-id" });
    const project = await createTestProject("test-user-id");
    projectId = project.id;
  });

  it("parses a PDF manual for an accessible project", async () => {
    parserMocks.parseBrandManualBytes.mockResolvedValue({
      brandKit: {
        brandName: "Mallow",
        primaryColors: [{ hex: "#123456" }],
        supportingColors: [],
        guidelineText: "Avoid gradients.",
      },
      warnings: [],
    });
    const res = await createTestApp().request("/brand-briefs/parse-manual", {
      method: "POST",
      body: makeManualForm(projectId),
    });

    expect(res.status).toBe(200);
    expect(parserMocks.parseBrandManualBytes).toHaveBeenCalledOnce();
    expect(await res.json()).toMatchObject({
      success: true,
      data: { brandKit: { brandName: "Mallow" }, warnings: [] },
    });
  });

  it("parses a PDF manual without requiring a project", async () => {
    parserMocks.parseBrandManualBytes.mockResolvedValue({
      brandKit: {
        brandName: "Mallow",
        primaryColors: [],
        supportingColors: [],
        guidelineText: "",
      },
      warnings: [],
    });

    const res = await createTestApp().request("/brand-briefs/parse-manual", {
      method: "POST",
      body: makeManualForm(),
    });

    expect(res.status).toBe(200);
    expect(parserMocks.parseBrandManualBytes).toHaveBeenCalledOnce();
  });

  it("rejects an oversized multipart body before parsing it", async () => {
    const res = await createTestApp().request("/brand-briefs/parse-manual", {
      method: "POST",
      headers: {
        "Content-Type": "multipart/form-data; boundary=test",
        "Content-Length": String(50 * 1024 * 1024 + 64 * 1024 + 1),
      },
      body: "--test--",
    });

    expect(res.status).toBe(413);
    expect(parserMocks.parseBrandManualBytes).not.toHaveBeenCalled();
  });

  it("rate limits paid brand manual parsing", async () => {
    parserMocks.parseBrandManualBytes.mockResolvedValue({
      brandKit: {
        brandName: "Mallow",
        primaryColors: [],
        supportingColors: [],
        guidelineText: "",
      },
      warnings: [],
    });
    const app = createTestApp();

    for (let index = 0; index < 5; index += 1) {
      const response = await app.request("/brand-briefs/parse-manual", {
        method: "POST",
        body: makeManualForm(projectId),
      });
      expect(response.status).toBe(200);
    }
    const limited = await app.request("/brand-briefs/parse-manual", {
      method: "POST",
      body: makeManualForm(projectId),
    });

    expect(limited.status).toBe(429);
    expect(parserMocks.parseBrandManualBytes).toHaveBeenCalledTimes(5);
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
    expect(json.data.brief.brandKitId).toBeDefined();
    expect(json.data.brief.visualDirection.typography.primaryFontId).toBe("inter");
  });

  it("lists one Brand Kit and binds it to another project", async () => {
    const app = createTestApp();
    const save = await app.request("/brand-briefs/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, brief: makeBrief(projectId, "ready") }),
    });
    const saved = (await save.json()) as BrandBriefJson;
    const brandKitId = saved.data.brief?.brandKitId;
    expect(brandKitId).toBeDefined();

    const list = await app.request("/brand-briefs/list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const listed = (await list.json()) as BrandKitListJson;
    expect(listed.data.brandKits).toEqual([
      expect.objectContaining({ id: brandKitId, name: "Luma Skin", projectCount: 1 }),
    ]);

    const otherProject = await createTestProject("test-user-id", { name: "Other Project" });
    const bind = await app.request("/brand-briefs/bind-project", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: otherProject.id, brandKitId }),
    });
    expect(bind.status).toBe(200);

    const get = await app.request("/brand-briefs/get", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: otherProject.id }),
    });
    const bound = (await get.json()) as BrandBriefJson;
    expect(bound.data.brief).toMatchObject({
      projectId: otherProject.id,
      brandKitId,
      identity: { name: "Luma Skin" },
    });

    const updatedList = await app.request("/brand-briefs/list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const updatedListed = (await updatedList.json()) as BrandKitListJson;
    expect(updatedListed.data.brandKits[0]?.projectCount).toBe(2);
  });

  it("does not list or bind draft Brand Kits", async () => {
    const app = createTestApp();
    const save = await app.request("/brand-briefs/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, brief: makeBrief(projectId, "draft") }),
    });
    const saved = (await save.json()) as BrandBriefJson;
    const brandKitId = saved.data.brief?.brandKitId;
    expect(brandKitId).toBeDefined();

    const list = await app.request("/brand-briefs/list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const listed = (await list.json()) as BrandKitListJson;
    expect(listed.data.brandKits).toEqual([]);

    const otherProject = await createTestProject("test-user-id", { name: "Other Project" });
    const bind = await app.request("/brand-briefs/bind-project", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: otherProject.id, brandKitId }),
    });
    expect(bind.status).toBe(404);
  });

  it("cannot bind another user's Brand Kit", async () => {
    await createTestUser({ id: "other-user-id" });
    const otherProject = await createTestProject("other-user-id");
    const otherBrief = await writeBrandBrief(
      otherProject.id,
      "other-user-id",
      makeBrief(otherProject.id, "ready"),
    );
    expect(otherBrief.brandKitId).toBeDefined();

    const res = await createTestApp().request("/brand-briefs/bind-project", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, brandKitId: otherBrief.brandKitId }),
    });

    expect(res.status).toBe(404);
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
