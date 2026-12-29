import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { agentEvents, agentRuns, generationTasks, projects } from "../../db/schema";
import { browseGenerationTasks } from "../../lib/generation-task-service";
import { createTestProject, createTestUser } from "../../test/setup";

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: {
      id: "generation-browse-test-user",
      name: "Test User",
      email: "generation-browse-test-user@example.com",
    },
    session: { id: "generation-browse-test-session" },
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

import browseRoute from "./browse";

describe("generation task history browsing", () => {
  it("keeps the recovery index predicate visible to generic prepared plans", async () => {
    const compile = vi.spyOn(PgDialect.prototype, "sqlToQuery");
    try {
      const projectId = randomUUID();
      const page = await browseGenerationTasks({
        userId: "generation-browse-test-user",
        projectId,
        size: 50,
        cursor: null,
        unappliedAgentDecompositions: true,
      });
      expect(page).toEqual({ tasks: [], nextCursor: null });
      const query = compile.mock.results
        .map((result) => result.value)
        .find((result) => result.sql.includes('from "generation_tasks"'));
      expect(query.sql).toContain(`"generation_tasks"."deleted_at" is null`);
      expect(query.sql).toContain(`"generation_tasks"."source" = 'agent'`);
      expect(query.sql).toContain(
        `"generation_tasks"."request_payload"->>'operation' = 'decompose'`,
      );
      expect(query.params).toContain(projectId);
    } finally {
      compile.mockRestore();
    }
  });

  it("pages direct UI generations by creation time and excludes Agent and edit tasks", async () => {
    const db = getDb();
    const user = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const imageId = randomUUID();
    const videoId = randomUUID();
    const base = {
      projectId: project.id,
      userId: user.id,
      status: "succeeded" as const,
      priority: 0,
      provider: "fal",
      reservedMicroUsd: 1,
      reservationStatus: "consumed" as const,
      attemptCount: 1,
    };

    await db.insert(generationTasks).values([
      {
        ...base,
        id: imageId,
        type: "image_generate",
        source: "ui",
        requestPayload: { prompt: "old image", model: "nano-banana-2" },
        providerModel: "nano-banana-2",
        createdAt: new Date("2026-08-20T00:00:00.000Z"),
        updatedAt: new Date("2026-08-23T00:00:00.000Z"),
      },
      {
        ...base,
        id: videoId,
        type: "video_generate",
        source: "ui",
        requestPayload: { prompt: "new video", model: "veo-3.1-fast-generate-preview" },
        providerModel: "veo-3.1-fast-generate-preview",
        createdAt: new Date("2026-08-21T00:00:00.000Z"),
        updatedAt: new Date("2026-08-21T00:00:00.000Z"),
      },
      {
        ...base,
        id: randomUUID(),
        type: "image_generate",
        source: "agent",
        requestPayload: { prompt: "Agent image", model: "nano-banana-2" },
        providerModel: "nano-banana-2",
      },
      {
        ...base,
        id: randomUUID(),
        type: "image_generate",
        source: "ui",
        requestPayload: {
          operation: "upscale",
          payload: { imageData: "image", upscaleFactor: "2x" },
        },
        providerModel: "seedvr-upscale",
      },
    ]);

    const first = await browseGenerationTasks({
      userId: user.id,
      projectId: project.id,
      size: 1,
      cursor: null,
      orderBy: "createdAt",
      directGenerationsOnly: true,
    });
    expect(first.tasks.map((task) => task.id)).toEqual([videoId]);
    expect(first.nextCursor).not.toBeNull();

    const second = await browseGenerationTasks({
      userId: user.id,
      projectId: project.id,
      size: 1,
      cursor: first.nextCursor,
      orderBy: "createdAt",
      directGenerationsOnly: true,
    });
    expect(second.tasks.map((task) => task.id)).toEqual([imageId]);
    expect(second.nextCursor).toBeNull();
  });
  it("pages original and retried Agent decompositions after lost responses, respecting their separate receipts", async () => {
    const db = getDb();
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    const other = await createTestUser();
    const otherProject = await createTestProject(other.id);
    const [run, wrongRun] = await db
      .insert(agentRuns)
      .values([
        { userId: user.id, projectId: project.id },
        { userId: user.id, projectId: project.id },
      ])
      .returning();
    const original = (toolCallId: string) => ({
      id: randomUUID(),
      projectId: project.id,
      userId: user.id,
      type: "image_generate" as const,
      source: "agent",
      status: "succeeded" as const,
      provider: "apimart",
      providerModel: "seedream-5-pro",
      reservedMicroUsd: 1,
      idempotencyKey: `agent:${run.id}:${toolCallId}`,
      requestPayload: {
        operation: "decompose" as const,
        payload: { imageUrl: "https://img.berryon.ai/layer.webp" },
        metadata: { agent: { runId: run.id, toolName: "decompose_image", toolCallId } },
      },
    });
    const unsaved = (["queued", "awaiting_submission", "running", "succeeded"] as const).map(
      (status, index) => ({ ...original(`step-${index}`), status }),
    );
    const saved = original("saved");
    const failed = { ...original("failed"), status: "failed" as const };
    const retry = (parent: { id: string }) => ({
      ...failed,
      status: "succeeded" as const,
      id: randomUUID(),
      idempotencyKey: `retry:${randomUUID()}:${parent.id}`,
    });
    const failedRetry = { ...retry(failed), status: "failed" as const };
    const retryAgain = { ...retry(failedRetry), createdAt: new Date("2025-01-01T00:00:00Z") };
    const savedRetry = retry(failed);
    const foreignParent = {
      ...failed,
      id: randomUUID(),
      userId: other.id,
      projectId: otherProject.id,
    };
    const wrongTool = original("wrong-tool");
    wrongTool.requestPayload.metadata.agent.toolName = "generate_image";
    await db.insert(generationTasks).values([
      ...unsaved,
      saved,
      wrongTool,
      failed,
      failedRetry,
      retryAgain,
      savedRetry,
      foreignParent,
      retry(foreignParent),
      { ...retry(failed), idempotencyKey: `retry:arbitrary:${failed.id}` },
      { ...retry(failed), requestPayload: original("different-origin").requestPayload },
      {
        ...retry(failed),
        requestPayload: {
          ...failed.requestPayload,
          payload: { imageUrl: "https://img.berryon.ai/different.webp" },
        },
      },
      { ...original("cancelled"), status: "cancelled" },
      { ...original("deleted"), deletedAt: new Date() },
      { ...original("ui"), source: "ui" },
      { ...original("retried"), idempotencyKey: `retry:${randomUUID()}:${randomUUID()}` },
      { ...original("legacy-retry"), idempotencyKey: null },
      {
        ...original("wrong-operation"),
        requestPayload: { operation: "generate", payload: { prompt: "image" } },
      },
      { ...original("other"), userId: other.id, projectId: otherProject.id },
    ]);
    // Default PostgreSQL timestamps can differ by microseconds invisible to JS Date.
    for (const [i, task] of unsaved.entries()) {
      await db
        .update(generationTasks)
        .set({
          createdAt: sql`'2026-01-01 UTC'::timestamptz + ${i + 1} * interval '1 microsecond'`,
        })
        .where(eq(generationTasks.id, task.id));
    }
    const receipt = {
      userId: user.id,
      projectId: project.id,
      runId: run.id,
      type: "canvas_change" as const,
      payload: {
        action: "create" as const,
        shapeIds: ["shape:result"],
        taskId: saved.id,
        toolCallId: "saved",
      },
    };
    const candidate = {
      ...receipt,
      payload: { ...receipt.payload, taskId: unsaved[0].id, toolCallId: "step-0" },
    };
    await db.insert(agentEvents).values([
      receipt,
      {
        ...receipt,
        payload: { ...receipt.payload, taskId: retryAgain.id, toolCallId: "failed" },
      },
      { ...candidate, runId: wrongRun.id },
      { ...candidate, payload: { ...candidate.payload, action: "delete" } },
      { ...candidate, payload: { ...candidate.payload, toolCallId: "another-call" } },
      { ...candidate, projectId: otherProject.id },
      { ...candidate, userId: other.id },
    ]);
    await db
      .update(projects)
      .set({
        canvasData: {
          document: {
            store: {
              "document:document": {
                meta: { appliedDecomposeTasks: [savedRetry.id, unsaved[0].id] },
              },
            },
          },
        },
      })
      .where(eq(projects.id, project.id));
    let cursor: string | null = null;
    const ids: string[] = [];
    for (let i = 0; i < unsaved.length + 1; i++) {
      const page = await browseGenerationTasks({
        userId: user.id,
        projectId: project.id,
        size: 1,
        cursor,
        unappliedAgentDecompositions: true,
      });
      ids.push(...page.tasks.map((task) => task.id));
      for (const task of page.tasks) {
        expect(task.retryOfTaskId).toBe(task.id === retryAgain.id ? failedRetry.id : null);
      }
      cursor = page.nextCursor;
      if (!cursor) break;
    }
    expect(ids).toEqual([...unsaved.map((task) => task.id).reverse(), retryAgain.id]);
    expect(cursor).toBeNull();
  });

  it("rejects malformed cursors with 400 instead of a database error", async () => {
    const app = new Hono().route("/browse", browseRoute);
    const projectId = randomUUID();
    for (const cursor of [
      "' OR 1=1 --|00000000-0000-0000-0000-000000000000",
      "2026-01-01T00:00:00.000Z' OR '1'='1|00000000-0000-0000-0000-000000000000",
      "2026-01-01T00:00:00.000Z|' OR 1=1--",
    ]) {
      const response = await app.request("/browse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, size: 5, cursor }),
      });
      expect(response.status).toBe(400);
    }
  });
});
