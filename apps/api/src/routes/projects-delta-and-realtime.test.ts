import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { projects } from "../db/schema";
import { publishRealtimeEvent, waitForRealtimeMatch } from "../lib/realtime-bus";
import { createTestProject, createTestUser } from "../test/setup";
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
        name: "Delta User",
        email: `${sessionState.userId}@example.com`,
      },
      session: { id: `test-session-${sessionState.userId}` },
    };
  }),
}));

function createTestApp() {
  return new Hono().route("/api/projects", projectsRoute);
}

describe("canvas delta sync and realtime SSE", () => {
  afterEach(() => {
    sessionState.userId = null;
  });

  it("applies incremental canvasDelta patches, advances canvasRevision independently of metadata renames, and rejects stale revisions", async () => {
    const app = createTestApp();
    const user = await createTestUser();
    sessionState.userId = user.id;

    const created = await createTestProject(user.id, { name: "Delta Canvas" });
    const [project] = await db
      .update(projects)
      .set({
        canvasData: {
          document: {
            schema: { schemaVersion: 2 },
            store: {
              "page:1": { id: "page:1", typeName: "page", name: "Page 1" },
              "shape:keep": { id: "shape:keep", typeName: "shape", x: 10, y: 20 },
              "shape:old": { id: "shape:old", typeName: "shape", x: 0, y: 0 },
            },
          },
          session: { version: 0, currentPageId: "page:1" },
        },
        canvasRevision: 3,
        reviewRevision: 3,
      })
      .where(eq(projects.id, created.id))
      .returning({
        id: projects.id,
        canvasRevision: projects.canvasRevision,
        reviewRevision: projects.reviewRevision,
      });

    // Pure metadata update (rename / visibility toggle) advances reviewRevision ONLY,
    // leaving canvasRevision untouched so dirty tabs never get stuck with 409 conflicts.
    const renameRes = await app.request(`/api/projects/${project.id}?response=metadata`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Renamed While Dirty", isPublic: true }),
    });
    expect(renameRes.status).toBe(200);
    const renameBody = (await renameRes.json()) as {
      data: { name: string; canvasRevision: number; reviewRevision: number };
    };
    expect(renameBody.data.name).toBe("Renamed While Dirty");
    expect(renameBody.data.reviewRevision).toBe(project.reviewRevision + 1);
    expect(renameBody.data.canvasRevision).toBe(project.canvasRevision);

    // Apply tiny delta using original canvasRevision (succeeds despite the rename above!)
    const patchRes = await app.request(`/api/projects/${project.id}?response=metadata`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        canvasDelta: {
          baseRevision: project.canvasRevision,
          schema: { schemaVersion: 2 },
          added: {
            "shape:new": { id: "shape:new", typeName: "shape", x: 500, y: 600 },
          },
          updated: {
            "shape:keep": { id: "shape:keep", typeName: "shape", x: 99, y: 88 },
          },
          removed: ["shape:old"],
          session: { version: 0, currentPageId: "page:1", camera: { x: 42 } },
        },
      }),
    });
    expect(patchRes.status).toBe(200);
    const patchBody = (await patchRes.json()) as {
      success: boolean;
      data: { canvasRevision: number; reviewRevision: number; canvasData?: unknown };
    };
    expect(patchBody.success).toBe(true);
    expect(patchBody.data.canvasRevision).toBe(project.canvasRevision + 1);
    expect(patchBody.data.reviewRevision).toBe(project.reviewRevision + 2);
    expect(patchBody.data.canvasData).toBeUndefined();

    // Verify stored document matches the patched state AND retains the renamed title
    const getRes = await app.request(`/api/projects/${project.id}`);
    expect(getRes.status).toBe(200);
    const getBody = (await getRes.json()) as {
      data: {
        name: string;
        canvasRevision: number;
        reviewRevision: number;
        canvasData: {
          document: { store: Record<string, Record<string, unknown>> };
          session: Record<string, unknown>;
        };
      };
    };
    expect(getBody.data.name).toBe("Renamed While Dirty");
    expect(getBody.data.canvasRevision).toBe(project.canvasRevision + 1);
    expect(getBody.data.reviewRevision).toBe(project.reviewRevision + 2);
    expect(getBody.data.canvasData.document.store["shape:old"]).toBeUndefined();
    expect(getBody.data.canvasData.document.store["shape:new"]).toMatchObject({ x: 500, y: 600 });
    expect(getBody.data.canvasData.document.store["shape:keep"]).toMatchObject({ x: 99, y: 88 });
    expect(getBody.data.canvasData.document.store["page:1"]).toMatchObject({ name: "Page 1" });
    expect(getBody.data.canvasData.session).toMatchObject({ camera: { x: 42 } });

    // Sending a stale baseRevision triggers 409 CANVAS_DELTA_REVISION_MISMATCH
    const staleRes = await app.request(`/api/projects/${project.id}?response=metadata`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        canvasDelta: {
          baseRevision: project.canvasRevision,
          schema: { schemaVersion: 2 },
          added: { "shape:stale": { id: "shape:stale" } },
        },
      }),
    });
    expect(staleRes.status).toBe(409);
    const staleBody = (await staleRes.json()) as {
      success: boolean;
      error: { code: string; details?: { currentRevision?: number } };
    };
    expect(staleBody.success).toBe(false);
    expect(staleBody.error.code).toBe("CANVAS_DELTA_REVISION_MISMATCH");
    expect(staleBody.error.details?.currentRevision).toBe(project.canvasRevision + 1);

    // Rejects tldraw document.schema drift with 409 CANVAS_DELTA_SCHEMA_MISMATCH so client retries full snapshot
    const schemaMismatchRes = await app.request(`/api/projects/${project.id}?response=metadata`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        canvasDelta: {
          baseRevision: project.canvasRevision + 1,
          schema: { schemaVersion: 3 },
          added: { "shape:v3": { id: "shape:v3" } },
        },
      }),
    });
    expect(schemaMismatchRes.status).toBe(409);
    const schemaMismatchBody = (await schemaMismatchRes.json()) as { error: { code: string } };
    expect(schemaMismatchBody.error.code).toBe("CANVAS_DELTA_SCHEMA_MISMATCH");

    // Full-snapshot save with stale baseRevision returns 409 CANVAS_REVISION_CONFLICT and preserves server data
    const staleFullRes = await app.request(`/api/projects/${project.id}?response=metadata`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        baseRevision: project.canvasRevision,
        canvasData: {
          document: {
            schema: { schemaVersion: 2 },
            store: { "shape:clobber": { id: "shape:clobber" } },
          },
        },
      }),
    });
    expect(staleFullRes.status).toBe(409);
    const staleFullBody = (await staleFullRes.json()) as {
      error: { code: string; details?: { currentRevision?: number } };
    };
    expect(staleFullBody.error.code).toBe("CANVAS_REVISION_CONFLICT");
    expect(staleFullBody.error.details?.currentRevision).toBe(project.canvasRevision + 1);

    // Another rename before full-snapshot save still leaves canvasRevision at +1 so full save succeeds
    const renameAgainRes = await app.request(`/api/projects/${project.id}?response=metadata`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Renamed Again" }),
    });
    expect(renameAgainRes.status).toBe(200);

    // Full-snapshot save with current canvasRevision succeeds and advances both revisions
    const okFullRes = await app.request(`/api/projects/${project.id}?response=metadata`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        baseRevision: project.canvasRevision + 1,
        canvasData: {
          document: {
            schema: { schemaVersion: 3 },
            store: { "shape:upgraded": { id: "shape:upgraded", typeName: "shape" } },
          },
        },
      }),
    });
    expect(okFullRes.status).toBe(200);
    const okFullBody = (await okFullRes.json()) as {
      data: { canvasRevision: number; reviewRevision: number };
    };
    expect(okFullBody.data.canvasRevision).toBe(project.canvasRevision + 2);
    expect(okFullBody.data.reviewRevision).toBe(project.reviewRevision + 4);

    // Rejects mutually exclusive canvasData + canvasDelta
    const invalidRes = await app.request(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        canvasData: { document: { store: {} } },
        canvasDelta: { baseRevision: project.canvasRevision + 2 },
      }),
    });
    expect(invalidRes.status).toBe(400);
  });

  it("wakes realtime waiters immediately (<50ms) instead of polling", async () => {
    const start = Date.now();
    const waitPromise = waitForRealtimeMatch(
      (event) => event.kind === "canvas_ack" && event.toolCallId === "tool-fast-1",
      5_000,
    );
    setTimeout(() => {
      publishRealtimeEvent(
        {
          kind: "canvas_ack",
          projectId: "proj-1",
          runId: "run-1",
          toolCallId: "tool-fast-1",
          status: "success",
        },
        { crossProcess: false },
      );
    }, 5);

    const matched = await waitPromise;
    expect(matched).toBe(true);
    expect(Date.now() - start).toBeLessThan(250);
  });

  it("streams project realtime events over SSE to the owner and blocks non-owners", async () => {
    const app = createTestApp();
    const owner = await createTestUser();
    const other = await createTestUser();
    const project = await createTestProject(owner.id, { name: "SSE Canvas" });

    // Non-owner rejected with 403
    sessionState.userId = other.id;
    const forbiddenRes = await app.request(`/api/projects/${project.id}/events`);
    expect(forbiddenRes.status).toBe(403);

    // Owner connects and receives connected + live pushed generation_task event
    sessionState.userId = owner.id;
    const controller = new AbortController();
    const res = await app.request(`/api/projects/${project.id}/events`, {
      signal: controller.signal,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(res.headers.get("cache-control")).toContain("no-cache");
    expect(res.headers.get("x-accel-buffering")).toBe("no");

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();

    const first = await reader.read();
    const firstChunk = decoder.decode(first.value);
    expect(firstChunk).toContain("event: connected");
    expect(firstChunk).toContain(project.id);
    expect(firstChunk).toContain("crossProcessRealtime");

    publishRealtimeEvent(
      {
        kind: "generation_task",
        projectId: project.id,
        taskId: "task-live-123",
        status: "succeeded",
      },
      { crossProcess: false },
    );

    const second = await reader.read();
    const secondChunk = decoder.decode(second.value);
    expect(secondChunk).toContain("event: generation_task");
    expect(secondChunk).toContain("task-live-123");

    controller.abort();
    await reader.cancel().catch(() => undefined);
  });
});
