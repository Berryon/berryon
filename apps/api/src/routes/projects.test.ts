import {
  createLegacyNodeFlowDocument,
  createNodeFlowDocument,
  generateImageSchema,
  type InpaintImage,
  migrateNodeFlowDocument,
} from "@repo/shared";
import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { aiImages, brandKits, projects } from "../db/schema";
import { mediaCdnUrl } from "../lib/media-url";
import { createTestProject, createTestUser } from "../test/setup";
import { verifyProjectAccess } from "./ai-images/helpers";
import historyRoute from "./ai-images/history";
import projectsRoute from "./projects";

const sessionState = vi.hoisted(() => ({
  userId: null as string | null,
}));

vi.mock("../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockImplementation(async () => {
    if (!sessionState.userId) return null;

    return {
      user: {
        id: sessionState.userId,
        name: "Test User",
        email: `${sessionState.userId}@example.com`,
      },
      session: { id: `test-session-${sessionState.userId}` },
    };
  }),
}));

function createTestApp() {
  const app = new Hono();
  app.route("/api/projects", projectsRoute);
  app.route("/api/images", historyRoute);
  return app;
}

interface ProjectListTestResponse {
  success: boolean;
  data: {
    projects: Array<{
      id: string;
      name: string;
      description: string | null;
      editorType?: "canvas" | "flow";
      images: Array<Record<string, unknown>>;
      [key: string]: unknown;
    }>;
    pagination: { page: number; limit: number; total: number };
  };
}

interface ProjectListProject {
  name: string;
  description?: string;
  canvasData?: unknown;
  createdAt?: Date;
  updatedAt?: Date;
}

async function createListProject(userId: string, project: ProjectListProject) {
  const created = await createTestProject(userId, {
    name: project.name,
    ...(project.description !== undefined ? { description: project.description } : {}),
  });
  if (project.canvasData !== undefined || project.createdAt || project.updatedAt) {
    await db
      .update(projects)
      .set({
        ...(project.canvasData !== undefined ? { canvasData: project.canvasData } : {}),
        ...(project.createdAt ? { createdAt: project.createdAt } : {}),
        ...(project.updatedAt ? { updatedAt: project.updatedAt } : {}),
      })
      .where(eq(projects.id, created.id));
  }
  return created;
}

function requestProjectList(body: Record<string, unknown>) {
  return createTestApp().request("/api/projects/list", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function listProjectData(body: Record<string, unknown>) {
  const response = await requestProjectList(body);
  expect(response.status).toBe(200);
  return (await response.json()) as ProjectListTestResponse;
}

describe("projects routes", () => {
  beforeEach(async () => {
    sessionState.userId = null;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("defaults new projects to Agent without backfilling existing projects", async () => {
    const user = await createTestUser();
    const oldProject = await createTestProject(user.id);
    sessionState.userId = user.id;
    const response = await createTestApp().request("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "New Agent canvas", isPublic: false }),
    });
    expect(response.status).toBe(201);
    const result = (await response.json()) as { data: { defaultChatComposerMode: string } };
    expect(result.data.defaultChatComposerMode).toBe("agent");
    const [old] = await db.select().from(projects).where(eq(projects.id, oldProject.id));
    expect(old.defaultChatComposerMode).toBeNull();
  });

  it("lists project summaries with POST without returning canvas data", async () => {
    const user = await createTestUser();
    const project = await createTestProject(user.id, { name: "Heavy Canvas Project" });
    sessionState.userId = user.id;

    await db
      .update(projects)
      .set({ canvasData: [{ id: "shape:secret", props: { prompt: "large canvas payload" } }] })
      .where(eq(projects.id, project.id));

    await db.insert(aiImages).values({
      projectId: project.id,
      userId: user.id,
      prompt: "large prompt should stay out of project list",
      r2Key: "projects/test/images/cover.png",
      r2Url: "https://img.berryon.ai/projects/test/images/cover.png",
      width: 1024,
      height: 768,
      fileSize: 2048,
      mimeType: "image/png",
      mediaType: "image",
    });

    const app = createTestApp();
    const response = await app.request("/api/projects/list", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ page: 1, limit: 10 }),
    });
    const json = (await response.json()) as ProjectListTestResponse;

    expect(response.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.projects).toHaveLength(1);
    expect(json.data.pagination).toEqual({ page: 1, limit: 10, total: 1 });

    const [projectSummary] = json.data.projects;
    expect(projectSummary).not.toHaveProperty("canvasData");
    expect(projectSummary).not.toHaveProperty("deletedAt");
    expect(projectSummary).toMatchObject({
      id: project.id,
      name: "Heavy Canvas Project",
      folderId: null,
      images: [
        {
          r2Url: "https://cdn.berryon.ai/projects/test/images/cover.png",
          mediaType: "image",
          width: 1024,
          height: 768,
        },
      ],
    });
    expect(projectSummary.images[0]).not.toHaveProperty("prompt");
  });

  describe.each(["PATCH", "DELETE", "HISTORY"])("%s authorization", (method) => {
    it.each([
      ["owner", 200],
      ["foreign", 403],
      ["missing", 404],
      ["deleted", 404],
      ["anonymous", 401],
    ])("preserves the %s response without loading canvas data", async (access, status) => {
      const owner = await createTestUser();
      const project = await createTestProject(owner.id);
      const canvasData = [{ id: "shape:private", props: { text: "private canvas" } }];
      await db
        .update(projects)
        .set({ canvasData, deletedAt: access === "deleted" ? new Date() : null })
        .where(eq(projects.id, project.id));
      sessionState.userId = owner.id;
      if (access === "foreign") sessionState.userId = (await createTestUser()).id;
      if (access === "anonymous") sessionState.userId = null;

      const lookup = vi.spyOn(db.query.projects, "findFirst");
      const id = access === "missing" ? crypto.randomUUID() : project.id;
      const path = method === "HISTORY" ? `/api/images/project/${id}` : `/api/projects/${id}`;
      const response = await createTestApp().request(path, {
        method: method === "HISTORY" ? "GET" : method,
        headers: { "content-type": "application/json" },
        ...(method === "PATCH" ? { body: JSON.stringify({ name: "Updated project" }) } : {}),
      });
      expect(response.status).toBe(status);
      if (access === "anonymous") {
        expect(lookup).not.toHaveBeenCalled();
        return;
      }
      expect(lookup).toHaveBeenCalledTimes(1);
      expect(lookup.mock.calls[0][0]?.columns).toEqual({ id: true, userId: true });
      const query = lookup.mock.results[0].value.toSQL().sql;
      expect(query).not.toContain("canvas_data");
      expect(query).toContain('"deleted_at" is null');

      if (access === "owner" && method === "PATCH") {
        expect(await response.json()).toMatchObject({
          data: { id: project.id, userId: owner.id, name: "Updated project", canvasData },
        });
      }
      const [persisted] = await db.select().from(projects).where(eq(projects.id, project.id));
      if (access === "owner" && method === "DELETE") {
        expect(persisted.deletedAt).not.toBeNull();
      } else if (access !== "owner") {
        expect(persisted.name).toBe(project.name);
        expect(persisted.deletedAt === null).toBe(access !== "deleted");
      }
    });
  });

  it.each([undefined, "full", "metadata"])(
    "preserves the %s PATCH contract and only returns canvas data for full responses",
    async (mode) => {
      const owner = await createTestUser();
      const project = await createTestProject(owner.id);
      sessionState.userId = owner.id;
      const canvasData = { document: { text: "snapshot".repeat(16000) }, session: {} };
      const prepared = vi.spyOn(db._.session, "prepareQuery");
      const query = mode ? `?response=${mode}` : "";
      const response = await createTestApp().request(`/api/projects/${project.id}${query}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ canvasData }),
      });
      expect(response.status).toBe(200);
      const body = await response.text();
      const result = JSON.parse(body);
      expect(result.data).toMatchObject({ id: project.id, userId: owner.id, reviewRevision: 1 });
      expect(prepared).toHaveBeenCalledTimes(2);
      const [authorization, update] = prepared.mock.calls.map(([statement]) => statement.sql);
      expect(authorization).not.toContain("canvas_data");
      expect(update).toContain('"review_revision" + 1');
      const returning = update.split(" returning ")[1];
      if (mode === "metadata") {
        expect(returning).not.toContain("canvas_data");
        expect(result.data).not.toHaveProperty("canvasData");
        expect(Buffer.byteLength(body)).toBeLessThan(2000);
      } else {
        expect(returning).toContain("canvas_data");
        expect(result.data.canvasData).toEqual(canvasData);
        expect(Buffer.byteLength(body)).toBeGreaterThan(100000);
      }
      const detailResponse = await createTestApp().request(`/api/projects/${project.id}`);
      expect(await detailResponse.json()).toMatchObject({
        data: { canvasData, reviewRevision: 1, images: [] },
      });
    },
  );

  it.each([
    ["owner", 200],
    ["foreign", 403],
    ["missing", 404],
    ["deleted", 404],
  ])("checks shared project access for %s without loading canvas data", async (access, status) => {
    const owner = await createTestUser();
    const project = await createTestProject(owner.id);
    if (access === "deleted") {
      await db.update(projects).set({ deletedAt: new Date() }).where(eq(projects.id, project.id));
    }
    const lookup = vi.spyOn(db.query.projects, "findFirst");
    const app = new Hono().get("/:id", async (c) => {
      const { error, project: accessibleProject } = await verifyProjectAccess(
        c,
        c.req.param("id"),
        access === "foreign" ? "foreign-user" : owner.id,
      );
      return error ?? c.json(accessibleProject);
    });
    const id = access === "missing" ? crypto.randomUUID() : project.id;
    const response = await app.request(`/${id}`);
    expect(response.status).toBe(status);
    expect(lookup.mock.calls[0][0]?.columns).toEqual({ id: true, userId: true });
    const query = lookup.mock.results[0].value.toSQL().sql;
    expect(query).not.toContain("canvas_data");
    expect(query).toContain('"deleted_at" is null');
    if (access === "owner") {
      expect(await response.json()).toEqual({ id: project.id, userId: owner.id });
    }
  });
});

describe("project list search, sort, filter, and total", () => {
  afterEach(() => vi.restoreAllMocks());

  it("matches search against name or description without case sensitivity", async () => {
    const user = await createTestUser();
    sessionState.userId = user.id;
    const nameMatch = await createListProject(user.id, {
      name: "Sunset sketch",
      description: "Warm gradients",
      canvasData: [],
    });
    const descriptionMatch = await createListProject(user.id, {
      name: "Ocean poster",
      description: "A deep blue sunset remix",
      canvasData: [],
    });
    await createListProject(user.id, {
      name: "Unrelated",
      description: "Nothing here",
      canvasData: [],
    });

    const lower = await listProjectData({ search: "sunset" });
    expect(lower.data.projects.map((project) => project.id).sort()).toEqual(
      [nameMatch.id, descriptionMatch.id].sort(),
    );
    expect(lower.data.pagination.total).toBe(2);

    const upper = await listProjectData({ search: "SUNSET" });
    expect(upper.data.projects.map((project) => project.id).sort()).toEqual(
      [nameMatch.id, descriptionMatch.id].sort(),
    );
    expect(upper.data.pagination.total).toBe(2);

    const missing = await listProjectData({ search: "no such project" });
    expect(missing.data.projects).toEqual([]);
    expect(missing.data.pagination.total).toBe(0);
  });

  it("sorts by updatedAt, createdAt, and name in both directions", async () => {
    const user = await createTestUser();
    sessionState.userId = user.id;
    await createListProject(user.id, {
      name: "Alpha",
      canvasData: [],
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-03-01T00:00:00.000Z"),
    });
    await createListProject(user.id, {
      name: "Beta",
      canvasData: [],
      createdAt: new Date("2026-02-01T00:00:00.000Z"),
      updatedAt: new Date("2026-02-01T00:00:00.000Z"),
    });
    await createListProject(user.id, {
      name: "Gamma",
      canvasData: [],
      createdAt: new Date("2026-03-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const cases = [
      { sort: "name", order: "asc", expected: ["Alpha", "Beta", "Gamma"] },
      { sort: "name", order: "desc", expected: ["Gamma", "Beta", "Alpha"] },
      { sort: "createdAt", order: "asc", expected: ["Alpha", "Beta", "Gamma"] },
      { sort: "createdAt", order: "desc", expected: ["Gamma", "Beta", "Alpha"] },
      { sort: "updatedAt", order: "asc", expected: ["Gamma", "Beta", "Alpha"] },
      { sort: "updatedAt", order: "desc", expected: ["Alpha", "Beta", "Gamma"] },
    ];
    for (const { sort, order, expected } of cases) {
      const listing = await listProjectData({ sort, order });
      expect(listing.data.projects.map((project) => project.name)).toEqual(expected);
      expect(listing.data.pagination.total).toBe(3);
    }
  });

  it("separates flow and canvas editors, including missing and JSON-null canvas data", async () => {
    const user = await createTestUser();
    sessionState.userId = user.id;
    const flow = await createListProject(user.id, {
      name: "Flow project",
      canvasData: createNodeFlowDocument(),
    });
    const tldraw = await createListProject(user.id, {
      name: "Tldraw canvas",
      canvasData: [{ id: "shape:one", typeName: "shape" }],
    });
    const defaultCanvas = await createListProject(user.id, {
      name: "Default canvas",
      canvasData: [],
    });
    const nullCanvas = await createListProject(user.id, {
      name: "JSON-null canvas",
      canvasData: [],
    });
    await db.execute(
      sql`UPDATE "projects" SET canvas_data = 'null'::json WHERE id = ${nullCanvas.id}`,
    );

    const all = await listProjectData({});
    expect(all.data.pagination.total).toBe(4);

    const flowOnly = await listProjectData({ editorType: "flow" });
    expect(flowOnly.data.projects.map((project) => project.id)).toEqual([flow.id]);
    expect(flowOnly.data.projects[0].editorType).toBe("flow");
    expect(flowOnly.data.pagination.total).toBe(1);

    const canvasOnly = await listProjectData({ editorType: "canvas" });
    expect(canvasOnly.data.projects.map((project) => project.id).sort()).toEqual(
      [tldraw.id, defaultCanvas.id, nullCanvas.id].sort(),
    );
    expect(canvasOnly.data.projects.every((project) => project.editorType === "canvas")).toBe(true);
    expect(canvasOnly.data.pagination.total).toBe(3);
  });

  it("keeps total independent of the page and paginates deterministically across ties", async () => {
    const user = await createTestUser();
    sessionState.userId = user.id;
    const sharedUpdatedAt = new Date("2026-04-01T00:00:00.000Z");
    const created: Array<{ id: string }> = [];
    for (const name of ["P1", "P2", "P3", "P4", "P5"]) {
      created.push(
        await createListProject(user.id, { name, canvasData: [], updatedAt: sharedUpdatedAt }),
      );
    }

    const pages = await Promise.all([
      listProjectData({ sort: "updatedAt", order: "desc", page: 1, limit: 2 }),
      listProjectData({ sort: "updatedAt", order: "desc", page: 2, limit: 2 }),
      listProjectData({ sort: "updatedAt", order: "desc", page: 3, limit: 2 }),
    ]);
    expect(pages.map((page) => page.data.pagination)).toEqual([
      { page: 1, limit: 2, total: 5 },
      { page: 2, limit: 2, total: 5 },
      { page: 3, limit: 2, total: 5 },
    ]);
    const pagedIds = pages.flatMap((page) => page.data.projects.map((project) => project.id));
    const ascendingIds = created.map((project) => project.id).sort();
    expect(pagedIds).toEqual([...ascendingIds].reverse());

    const ascending = await listProjectData({ sort: "updatedAt", order: "asc", page: 2, limit: 2 });
    expect(ascending.data.projects.map((project) => project.id)).toEqual(ascendingIds.slice(2, 4));

    // Repeating the request keeps the id tiebreaker order stable for equal sort values.
    const repeat = await listProjectData({ sort: "updatedAt", order: "desc", page: 1, limit: 2 });
    expect(repeat.data.projects.map((project) => project.id)).toEqual(
      pages[0].data.projects.map((project) => project.id),
    );

    const beyond = await listProjectData({ sort: "updatedAt", order: "desc", page: 4, limit: 2 });
    expect(beyond.data.projects).toEqual([]);
    expect(beyond.data.pagination).toEqual({ page: 4, limit: 2, total: 5 });
  });

  it("scopes search, editor type filters, sort, and total to the requesting owner", async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const mine = await createListProject(owner.id, {
      name: "Shared sunset",
      description: "owned by the requester",
      canvasData: [],
    });
    const foreign = await createListProject(other.id, {
      name: "Shared sunset",
      description: "owned by someone else",
      canvasData: createNodeFlowDocument(),
    });
    sessionState.userId = owner.id;

    const searched = await listProjectData({ search: "sunset" });
    expect(searched.data.projects.map((project) => project.id)).toEqual([mine.id]);
    expect(searched.data.pagination.total).toBe(1);

    const all = await listProjectData({});
    expect(all.data.projects.map((project) => project.id)).toEqual([mine.id]);
    expect(all.data.projects.map((project) => project.id)).not.toContain(foreign.id);
    expect(all.data.pagination.total).toBe(1);

    const flow = await listProjectData({ editorType: "flow" });
    expect(flow.data.projects).toEqual([]);
    expect(flow.data.pagination.total).toBe(0);
  });

  it("rejects unsupported sort, order, and editor type values on both list routes", async () => {
    const user = await createTestUser();
    sessionState.userId = user.id;

    for (const body of [{ sort: "title" }, { order: "newest" }, { editorType: "tldraw" }]) {
      const response = await requestProjectList(body);
      expect(response.status).toBe(400);
    }

    for (const query of ["sort=title", "order=newest", "editorType=tldraw"]) {
      const response = await createTestApp().request(`/api/projects?${query}`);
      expect(response.status).toBe(400);
    }
  });

  it("keeps legacy page/limit-only requests working on POST and GET", async () => {
    const user = await createTestUser();
    sessionState.userId = user.id;
    const older = await createListProject(user.id, {
      name: "Older",
      canvasData: [],
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    const newer = await createListProject(user.id, {
      name: "Newer",
      canvasData: [],
      createdAt: new Date("2026-02-01T00:00:00.000Z"),
      updatedAt: new Date("2026-02-01T00:00:00.000Z"),
    });

    const empty = await listProjectData({});
    expect(empty.data.projects.map((project) => project.id)).toEqual([newer.id, older.id]);
    expect(empty.data.pagination).toEqual({ page: 1, limit: 10, total: 2 });

    const explicit = await listProjectData({ page: 1, limit: 10 });
    expect(explicit.data.projects.map((project) => project.id)).toEqual([newer.id, older.id]);
    expect(explicit.data.pagination).toEqual({ page: 1, limit: 10, total: 2 });

    const response = await createTestApp().request("/api/projects?page=1&limit=10");
    expect(response.status).toBe(200);
    const json = (await response.json()) as ProjectListTestResponse;
    expect(json.data.projects.map((project) => project.id)).toEqual([newer.id, older.id]);
    expect(json.data.pagination).toEqual({ page: 1, limit: 10, total: 2 });
  });
});

describe("flow project persistence", () => {
  afterEach(() => vi.restoreAllMocks());

  async function createFlowProject() {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const response = await createTestApp().request("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Flow", canvasData: createNodeFlowDocument() }),
    });
    expect(response.status).toBe(201);
    const { data } = (await response.json()) as { data: { id: string; canvasData: unknown } };
    expect(data.canvasData).toEqual(createNodeFlowDocument());
    return { id: data.id, owner };
  }

  function patchProject(id: string, body: unknown) {
    return createTestApp().request(`/api/projects/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("lists flow editor summaries and allows metadata updates and deletion", async () => {
    const project = await createFlowProject();
    const listed = await createTestApp().request("/api/projects/list", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    const listing = (await listed.json()) as ProjectListTestResponse;
    expect(listing.data.projects[0]).toMatchObject({ id: project.id, editorType: "flow" });
    expect(listing.data.projects[0]).not.toHaveProperty("canvasData");
    const renamed = await patchProject(project.id, { name: "Renamed flow" });
    expect(renamed.status).toBe(200);
    expect(await renamed.json()).toMatchObject({
      data: { name: "Renamed flow", canvasData: createNodeFlowDocument() },
    });
    const deleted = await createTestApp().request(`/api/projects/${project.id}`, {
      method: "DELETE",
    });
    expect(deleted.status).toBe(200);
  });

  it("stores flow media as durable keys and resolves them on read", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const document = createNodeFlowDocument();
    document.nodes.push({
      id: "reference",
      type: "image",
      position: { x: 0, y: 0 },
      title: "",
      media: {
        id: "media-1",
        url: "https://media.berryon.ai/projects/p/images/a.png",
        width: 1024,
        height: 1024,
      },
      draft: { prompt: "", count: 1 },
      origin: null,
    });
    const created = await createTestApp().request("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Media flow", canvasData: document }),
    });
    expect(created.status).toBe(201);
    const { data } = (await created.json()) as { data: { id: string; canvasData: unknown } };
    // Keys are host-agnostic, so reads resolve to the configured canonical CDN host.
    const resolved = structuredClone(document);
    resolved.nodes[0]!.media!.url = "https://cdn.berryon.ai/projects/p/images/a.png";
    expect(data.canvasData).toEqual(resolved);

    const stored = await db.query.projects.findFirst({ where: eq(projects.id, data.id) });
    expect(stored?.canvasData).toMatchObject({
      nodes: [{ media: { url: "projects/p/images/a.png" } }],
    });

    const read = await createTestApp().request(`/api/projects/${data.id}`);
    expect(read.status).toBe(200);
    const readBody = (await read.json()) as { data: { canvasData: unknown } };
    expect(readBody.data.canvasData).toEqual(resolved);
  });

  it("rejects replacing either editor with the other and preserves persisted documents", async () => {
    const flow = await createFlowProject();
    const legacy = await createTestProject(flow.owner.id);
    const flowDocument = { ...createNodeFlowDocument(), revision: 1 };
    expect((await patchProject(flow.id, { canvasData: [] })).status).toBe(409);
    expect((await patchProject(legacy.id, { canvasData: flowDocument })).status).toBe(409);
    const stored = await db.query.projects.findFirst({ where: eq(projects.id, flow.id) });
    expect(stored?.canvasData).toEqual(createNodeFlowDocument());
  });

  it("rejects malformed flow markers and foreign-project generation requests", async () => {
    const project = await createFlowProject();
    expect(
      (await patchProject(project.id, { canvasData: { format: "berryon-node-flow", version: 99 } }))
        .status,
    ).toBe(400);
    const document = { ...createNodeFlowDocument(), revision: 1 };
    document.nodes.push({
      id: "owner",
      type: "image",
      position: { x: 0, y: 0 },
      title: "",
      media: null,
      draft: { prompt: "", count: 1 },
      origin: null,
    });
    document.runs.push({
      nodeId: "owner",
      inputs: [],
      id: crypto.randomUUID(),
      request: {
        kind: "image",
        input: generateImageSchema.parse({ projectId: crypto.randomUUID(), prompt: "Foreign" }),
      },
      taskId: null,
      status: "submitting",
      results: [],
      error: null,
    });
    expect((await patchProject(project.id, { canvasData: document })).status).toBe(400);
    document.runs[0].request.input.projectId = project.id;
    document.nodes[0].userResized = true;
    document.runs[0].promptParts = [{ type: "image-slot", number: 50 }];
    document.runs[0].textInputs = [{ nodeId: "caption", text: "A caption" }];
    document.runs[0].inputs = Array.from({ length: 70 }, (_, index) => ({
      nodeId: `ref-${index}`,
      mediaType: "image" as const,
      media: { id: `image-${index}`, url: `https://img.berryon.ai/assets/image-${index}.png` },
    }));
    const saved = await patchProject(project.id, { canvasData: document });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({
      data: {
        canvasData: {
          nodes: expect.arrayContaining([expect.objectContaining({ userResized: true })]),
          runs: [
            {
              textInputs: document.runs[0].textInputs,
              promptParts: document.runs[0].promptParts,
              inputs: expect.arrayContaining([
                expect.objectContaining({ mediaType: "image", nodeId: "ref-69" }),
              ]),
            },
          ],
        },
      },
    });
  });

  it("round trips a pending flow edit and checks the project before accepting mask references", async () => {
    const project = await createFlowProject();
    const document = { ...createNodeFlowDocument(), revision: 1 };
    const imageData = mediaCdnUrl(`projects/${project.id}/images/original.png`);
    const maskData = mediaCdnUrl(`projects/${project.id}/images/mask.png`);
    document.nodes.push({
      id: "edit",
      type: "image",
      title: "",
      position: { x: 0, y: 0 },
      draft: { prompt: "", count: 1 },
      media: null,
      origin: null,
    });
    const input: InpaintImage = {
      projectId: crypto.randomUUID(),
      imageData,
      maskData,
      prompt: "flowers",
    };
    document.runs.push({
      nodeId: "edit",
      id: crypto.randomUUID(),
      inputs: [],
      taskId: null,
      results: [],
      status: "submitting",
      error: null,
      request: { kind: "image-edit", operation: "repaint", approvedMicroUsd: 1200, input },
    });
    expect((await patchProject(project.id, { canvasData: document })).status).toBe(400);
    input.projectId = project.id;
    expect((await patchProject(project.id, { canvasData: document })).status).toBe(200);
    const read = await createTestApp().request(`/api/projects/${project.id}`);
    expect(await read.json()).toMatchObject({ data: { canvasData: document } });
  });

  it("stores compact finished takes and keeps enforcing their project ownership", async () => {
    const project = await createFlowProject();
    const id = crypto.randomUUID();
    const mediaId = crypto.randomUUID();
    const url = `https://img.berryon.ai/projects/${project.id}/images/${mediaId}.png`;
    const canvasData = {
      ...createNodeFlowDocument(),
      revision: 1,
      nodes: [
        {
          id: "owner",
          type: "image",
          position: { x: 0, y: 0 },
          title: "",
          media: { id: mediaId, url },
          draft: { prompt: "Local", count: 1 },
          origin: { runId: id, mediaId },
          resultHistory: [{ runId: id, mediaIds: [mediaId] }],
        },
      ],
      runs: [
        {
          nodeId: "owner",
          id,
          inputs: [],
          taskId: crypto.randomUUID(),
          error: null,
          status: "succeeded",
          results: [{ mediaId, mediaType: "image", url, coverUrl: url }],
          promptParts: [{ type: "text", text: "Local" }],
          textInputs: [{ nodeId: "source", text: " upstream " }],
          request: {
            kind: "image",
            input: generateImageSchema.parse({ projectId: project.id, prompt: "upstream Local" }),
          },
        },
      ],
    };
    const saved = await patchProject(project.id, { canvasData });
    expect(saved.status).toBe(200);
    const row = await db.query.projects.findFirst({ where: eq(projects.id, project.id) });
    expect(JSON.stringify(row?.canvasData)).not.toContain("upstream");
    expect(JSON.stringify(row?.canvasData)).not.toContain("coverUrl");
    const { data } = (await saved.json()) as { data: { canvasData: typeof canvasData } };
    const compact = data.canvasData;
    expect(compact.runs[0].request.input).not.toHaveProperty("prompt");
    expect(compact.runs[0].promptParts).toEqual(canvasData.runs[0].promptParts);
    compact.revision++;
    compact.runs[0].request.input.projectId = crypto.randomUUID();
    expect((await patchProject(project.id, { canvasData: compact })).status).toBe(400);
    compact.runs[0].request.input.projectId = project.id;
    expect((await patchProject(project.id, { canvasData: compact })).status).toBe(200);
  });

  it("keeps a renamed title during autosave and reports the stored flow revision", async () => {
    const project = await createFlowProject();
    expect((await patchProject(project.id, { name: "Renamed" })).status).toBe(200);
    const canvasData = { ...createNodeFlowDocument(), revision: 1 };
    const saved = await patchProject(project.id, { canvasData });
    expect(await saved.json()).toMatchObject({ data: { name: "Renamed" } });
    await db.update(projects).set({ canvasRevision: 12 }).where(eq(projects.id, project.id));
    const stale = await patchProject(project.id, { canvasData, baseRevision: 12 });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({
      error: {
        code: "FLOW_REVISION_CONFLICT",
        details: {
          reason: "revision_mismatch",
          currentRevision: 1,
        },
      },
    });
  });

  it("atomically accepts one concurrent revision and rejects stale, skipped, and zero revisions", async () => {
    const project = await createFlowProject();
    expect((await patchProject(project.id, { canvasData: createNodeFlowDocument() })).status).toBe(
      409,
    );
    expect(
      (await patchProject(project.id, { canvasData: { ...createNodeFlowDocument(), revision: 2 } }))
        .status,
    ).toBe(409);
    const first = { ...createNodeFlowDocument(), revision: 1 };
    const second = { ...createNodeFlowDocument(), revision: 1 };
    first.viewport.x = 100;
    second.viewport.x = 200;
    const responses = await Promise.all([
      patchProject(project.id, { canvasData: first }),
      patchProject(project.id, { canvasData: second }),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect((await patchProject(project.id, { canvasData: first })).status).toBe(409);
    const stored = await db.query.projects.findFirst({ where: eq(projects.id, project.id) });
    expect(stored?.canvasData).toMatchObject({ revision: 1 });
    expect(stored?.reviewRevision).toBe(1);
    const next = { ...createNodeFlowDocument(), revision: 2 };
    expect((await patchProject(project.id, { canvasData: next })).status).toBe(200);
  });
});

describe("flow document version compatibility", () => {
  function patch(id: string, canvasData: unknown) {
    return createTestApp().request(`/api/projects/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ canvasData }),
    });
  }

  it("reads v1 unchanged, allows v1 saves and upgrades once, and rejects v2 downgrades", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const project = await createTestProject(owner.id);
    const legacy = createLegacyNodeFlowDocument();
    legacy.variants.run = {
      id: crypto.randomUUID(),
      taskId: crypto.randomUUID(),
      status: "queued",
      results: [],
      error: null,
      request: {
        kind: "image",
        input: generateImageSchema.parse({ projectId: project.id, prompt: "Frozen paid request" }),
      },
    };
    await db.update(projects).set({ canvasData: legacy }).where(eq(projects.id, project.id));
    const detail = await createTestApp().request(`/api/projects/${project.id}`);
    expect(await detail.json()).toMatchObject({ data: { canvasData: legacy, reviewRevision: 0 } });
    const before = await db.query.projects.findFirst({ where: eq(projects.id, project.id) });
    expect(before?.canvasData).toEqual(legacy);
    legacy.revision = 1;
    expect((await patch(project.id, legacy)).status).toBe(200);
    const upgraded = { ...migrateNodeFlowDocument(legacy), revision: 2 };
    expect((await patch(project.id, upgraded)).status).toBe(200);
    const stored = await db.query.projects.findFirst({ where: eq(projects.id, project.id) });
    expect(stored?.canvasData).toEqual(upgraded);
    expect(upgraded.runs[0]).toMatchObject(legacy.variants.run);
    expect((await patch(project.id, { ...legacy, revision: 3 })).status).toBe(409);
    expect((await patch(project.id, { ...upgraded, revision: 3 })).status).toBe(200);
  });

  it("serializes simultaneous old-client save and migration with the same base revision", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const project = await createTestProject(owner.id);
    const legacy = createLegacyNodeFlowDocument();
    await db.update(projects).set({ canvasData: legacy }).where(eq(projects.id, project.id));
    const migrated = { ...migrateNodeFlowDocument(legacy), revision: 1 };
    const responses = await Promise.all([
      patch(project.id, { ...legacy, revision: 1 }),
      patch(project.id, migrated),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
  });

  it("checks the project identity inside legacy run requests before upgrading", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const project = await createTestProject(owner.id);
    const legacy = createLegacyNodeFlowDocument();
    await db.update(projects).set({ canvasData: legacy }).where(eq(projects.id, project.id));
    legacy.revision = 1;
    legacy.variants.run = {
      id: crypto.randomUUID(),
      taskId: null,
      status: "unknown",
      results: [],
      error: null,
      request: {
        kind: "image",
        input: generateImageSchema.parse({ projectId: crypto.randomUUID(), prompt: "Foreign" }),
      },
    };
    expect((await patch(project.id, legacy)).status).toBe(400);
    expect((await patch(project.id, migrateNodeFlowDocument(legacy))).status).toBe(400);
  });

  it("revalidates GET /:id via metadata-only weak ETag 304 and preserves session isolation", async () => {
    const app = createTestApp();
    const owner = await createTestUser();
    const foreign = await createTestUser();
    sessionState.userId = owner.id;
    const project = await createTestProject(owner.id);

    const first = await app.request(`/api/projects/${project.id}`);
    expect(first.status).toBe(200);
    const etag = first.headers.get("etag");
    expect(etag).toMatch(/^W\/"proj:/);
    expect(first.headers.get("vary")).toContain("Cookie");
    expect(first.headers.get("cache-control")).toBe("private, no-cache");

    const second = await app.request(`/api/projects/${project.id}`, {
      headers: { "If-None-Match": etag! },
    });
    expect(second.status).toBe(304);
    expect(second.headers.get("vary")).toContain("Cookie");
    expect(second.headers.get("etag")).toBe(etag);

    sessionState.userId = foreign.id;
    const foreignRes = await app.request(`/api/projects/${project.id}`, {
      headers: { "If-None-Match": etag! },
    });
    expect(foreignRes.status).toBe(403);

    sessionState.userId = owner.id;
    await app.request(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Renamed" }),
    });
    const afterRename = await app.request(`/api/projects/${project.id}`, {
      headers: { "If-None-Match": etag! },
    });
    expect(afterRename.status).toBe(200);
    expect(afterRename.headers.get("etag")).not.toBe(etag);

    const renamedEtag = afterRename.headers.get("etag")!;
    const [videoRow] = await db
      .insert(aiImages)
      .values({
        projectId: project.id,
        userId: owner.id,
        prompt: "video",
        r2Key: `projects/${project.id}/video.mp4`,
        r2Url: `https://cdn.example/projects/${project.id}/video.mp4`,
        model: "upload",
        mediaType: "video",
        width: 1280,
        height: 720,
        fileSize: 1024,
      })
      .returning();
    const withVideo = await app.request(`/api/projects/${project.id}`, {
      headers: { "If-None-Match": renamedEtag },
    });
    expect(withVideo.status).toBe(200);
    const videoEtag = withVideo.headers.get("etag")!;
    expect(videoEtag).not.toBe(renamedEtag);

    await db
      .update(aiImages)
      .set({ coverR2Url: `https://cdn.example/projects/${project.id}/cover.jpg` })
      .where(eq(aiImages.id, videoRow.id));
    const afterCover = await app.request(`/api/projects/${project.id}`, {
      headers: { "If-None-Match": videoEtag },
    });
    expect(afterCover.status).toBe(200);
    expect(afterCover.headers.get("etag")).not.toBe(videoEtag);

    const coverEtag = afterCover.headers.get("etag")!;
    const [kit] = await db
      .insert(brandKits)
      .values({ userId: owner.id, name: "Kit", content: {} as never })
      .returning();
    await db.update(projects).set({ brandKitId: kit.id }).where(eq(projects.id, project.id));
    const withKit = await app.request(`/api/projects/${project.id}`, {
      headers: { "If-None-Match": coverEtag },
    });
    expect(withKit.status).toBe(200);
    const kitEtag = withKit.headers.get("etag")!;
    expect(kitEtag).not.toBe(coverEtag);

    await db.delete(brandKits).where(eq(brandKits.id, kit.id));
    const afterKitDelete = await app.request(`/api/projects/${project.id}`, {
      headers: { "If-None-Match": kitEtag },
    });
    expect(afterKitDelete.status).toBe(200);
    expect(afterKitDelete.headers.get("etag")).not.toBe(kitEtag);
  });
});
