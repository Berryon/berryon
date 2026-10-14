import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { aiImages, projects } from "../db/schema";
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
      images: Array<Record<string, unknown>>;
      [key: string]: unknown;
    }>;
  };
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
      r2Url: "https://img.berryon.art/projects/test/images/cover.png",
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

    const [projectSummary] = json.data.projects;
    expect(projectSummary).not.toHaveProperty("canvasData");
    expect(projectSummary).not.toHaveProperty("deletedAt");
    expect(projectSummary).toMatchObject({
      id: project.id,
      name: "Heavy Canvas Project",
      images: [
        {
          r2Url: "https://img.berryon.art/projects/test/images/cover.png",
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
