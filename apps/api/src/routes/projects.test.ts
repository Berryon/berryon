import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { aiImages, projects } from "../db/schema";
import { cleanupDatabase, createTestProject, createTestUser } from "../test/setup";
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
    await cleanupDatabase();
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
});
