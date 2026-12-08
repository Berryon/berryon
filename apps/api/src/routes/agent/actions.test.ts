import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentEvents, agentRuns, generationTasks, projects } from "../../db/schema";
import { browseGenerationTasks } from "../../lib/generation-task-service";
import { createTestProject, createTestUser } from "../../test/setup";
import actionsRoute from "./actions";
import { waitForCanvasActionAcks } from "./canvas-action-ack-wait";

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: { id: "test-user-id", name: "Test User", email: "test@example.com" },
    session: { id: "test-session-id" },
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

describe("Agent canvas action acknowledgement", () => {
  let projectId: string;
  let runId: string;

  beforeEach(async () => {
    const user = await createTestUser({ id: "test-user-id", balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    projectId = project.id;
    const [run] = await db
      .insert(agentRuns)
      .values({ projectId, userId: user.id, status: "completed" })
      .returning();
    runId = run.id;
    await db.insert(agentEvents).values([
      {
        runId,
        projectId,
        userId: user.id,
        type: "tool_call",
        payload: {
          toolCallId: "tool-move",
          toolName: "move_shape",
          input: { shapeId: "shape:hero", x: 120, y: 80 },
          mutatesCanvas: true,
          costsCredits: false,
        },
      },
      {
        runId,
        projectId,
        userId: user.id,
        type: "tool_status",
        payload: {
          toolCallId: "tool-move",
          toolName: "move_shape",
          status: "dispatched",
          mutatesCanvas: true,
          costsCredits: false,
        },
      },
    ]);
  });

  it("rejects an acknowledged snapshot with an inaccessible image before recording success", async () => {
    const app = new Hono().route("/actions", actionsRoute);
    const response = await app.request("/actions/ack", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        runId,
        projectId,
        toolCallId: "tool-move",
        success: true,
        canvasContext: {
          shapes: [
            {
              id: "shape:hero",
              type: "image",
              x: 0,
              y: 0,
              w: 400,
              h: 400,
              props: { assetUrl: `https://img.berryon.ai/projects/${projectId}/unconfirmed.webp` },
            },
          ],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 1200, h: 800 },
        },
      }),
    });
    expect(response.status).toBe(403);
    const rows = await db.select().from(agentEvents).where(eq(agentEvents.runId, runId));
    expect(rows).toHaveLength(2);
  });

  it("records success and a canvas change only after the client confirms persistence", async () => {
    const app = new Hono().route("/actions", actionsRoute);
    const canvasContext = {
      shapes: [{ id: "shape:hero", type: "image", x: 120, y: 80, w: 400, h: 400 }],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 1200, h: 800 },
      assets: [],
      taskSummaries: [],
    };
    const body = {
      runId,
      projectId,
      toolCallId: "tool-move",
      success: true,
      canvasContext,
    };

    const first = await app.request("/actions/ack", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const replay = await app.request("/actions/ack", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    expect(first.status).toBe(200);
    expect(replay.status).toBe(200);
    const rows = await db
      .select()
      .from(agentEvents)
      .where(and(eq(agentEvents.runId, runId), eq(agentEvents.userId, "test-user-id")));
    expect(
      rows.filter(
        (row) =>
          row.type === "tool_status" &&
          (row.payload as { toolCallId?: string; status?: string }).toolCallId === "tool-move" &&
          (row.payload as { status?: string }).status === "success",
      ),
    ).toHaveLength(1);
    expect(rows.find((row) => row.type === "canvas_change")?.payload).toEqual({
      action: "move",
      shapeIds: ["shape:hero"],
      toolCallId: "tool-move",
    });
    expect(
      await waitForCanvasActionAcks({
        runId,
        projectId,
        userId: "test-user-id",
        toolCallIds: ["tool-move"],
        timeoutMs: 100,
      }),
    ).toEqual(new Map([["tool-move", { status: "success", canvasContext }]]));
  });

  it("ignores earlier tool errors when waiting for a later acknowledgement", async () => {
    await db.insert(agentEvents).values([
      {
        runId,
        projectId,
        userId: "test-user-id",
        type: "tool_status",
        payload: {
          toolCallId: "tool-earlier",
          toolName: "arrange_shapes",
          status: "error",
          error: "Correctable model input",
          mutatesCanvas: true,
          costsCredits: false,
        },
      },
      {
        runId,
        projectId,
        userId: "test-user-id",
        type: "tool_status",
        payload: {
          toolCallId: "tool-move",
          toolName: "move_shape",
          status: "success",
          mutatesCanvas: true,
          costsCredits: false,
        },
      },
    ]);

    expect(
      await waitForCanvasActionAcks({
        runId,
        projectId,
        userId: "test-user-id",
        toolCallIds: ["tool-move"],
        timeoutMs: 100,
      }),
    ).toEqual(new Map([["tool-move", { status: "success" }]]));
  });

  it("rejects acknowledgements that are not correlated to a dispatched canvas tool", async () => {
    const app = new Hono().route("/actions", actionsRoute);
    const response = await app.request("/actions/ack", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        runId,
        projectId,
        toolCallId: "tool-invented",
        success: true,
      }),
    });

    expect(response.status).toBe(400);
  });

  it("records a client-confirmed script shape once", async () => {
    await db.insert(agentEvents).values([
      {
        runId,
        projectId,
        userId: "test-user-id",
        type: "tool_call",
        payload: {
          toolCallId: "tool-script",
          toolName: "create_script",
          input: { title: "Concept", content: "Museum camera paperweight" },
          mutatesCanvas: true,
          costsCredits: false,
        },
      },
      {
        runId,
        projectId,
        userId: "test-user-id",
        type: "tool_status",
        payload: {
          toolCallId: "tool-script",
          toolName: "create_script",
          status: "dispatched",
          mutatesCanvas: true,
          costsCredits: false,
        },
      },
    ]);
    const app = new Hono().route("/actions", actionsRoute);
    const body = {
      runId,
      projectId,
      toolCallId: "tool-script",
      success: true,
      canvasChange: { action: "create", shapeIds: ["shape:script"] },
    };

    for (let attempt = 0; attempt < 2; attempt += 1) {
      expect(
        (
          await app.request("/actions/ack", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          })
        ).status,
      ).toBe(200);
    }

    const rows = await db
      .select()
      .from(agentEvents)
      .where(and(eq(agentEvents.runId, runId), eq(agentEvents.userId, "test-user-id")));
    expect(
      rows
        .filter(
          (row) =>
            row.type === "canvas_change" &&
            (row.payload as { toolCallId?: string }).toolCallId === "tool-script",
        )
        .map((row) => row.payload),
    ).toEqual([
      {
        action: "create",
        shapeIds: ["shape:script"],
        toolCallId: "tool-script",
      },
    ]);
  });

  it("records a terminal generation result without replaying the paid tool", async () => {
    const taskId = "33333333-3333-4333-8333-333333333333";
    await db.insert(agentEvents).values([
      {
        runId,
        projectId,
        userId: "test-user-id",
        type: "tool_call",
        payload: {
          toolCallId: "tool-image",
          toolName: "generate_image",
          input: { prompt: "Cast-metal camera paperweight" },
          mutatesCanvas: true,
          costsCredits: true,
        },
      },
      {
        runId,
        projectId,
        userId: "test-user-id",
        type: "tool_status",
        payload: {
          toolCallId: "tool-image",
          toolName: "generate_image",
          status: "pending",
          taskId,
          mutatesCanvas: true,
          costsCredits: true,
        },
      },
      {
        runId,
        projectId,
        userId: "test-user-id",
        type: "tool_status",
        payload: {
          toolCallId: "tool-image",
          toolName: "generate_image",
          status: "success",
          taskId,
          taskStatus: "succeeded",
          mutatesCanvas: true,
          costsCredits: true,
        },
      },
    ]);
    const app = new Hono().route("/actions", actionsRoute);
    const body = {
      runId,
      projectId,
      toolCallId: "tool-image",
      success: true,
      canvasChange: {
        action: "update",
        shapeIds: ["shape:image-result"],
        taskId,
      },
    };

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await app.request("/actions/ack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ data: { status: "success" } });
    }

    const rows = await db
      .select()
      .from(agentEvents)
      .where(and(eq(agentEvents.runId, runId), eq(agentEvents.userId, "test-user-id")));
    expect(
      rows
        .filter(
          (row) =>
            row.type === "canvas_change" &&
            (row.payload as { toolCallId?: string }).toolCallId === "tool-image",
        )
        .map((row) => row.payload),
    ).toEqual([
      {
        action: "update",
        shapeIds: ["shape:image-result"],
        taskId,
        toolCallId: "tool-image",
      },
    ]);
  });
  it("acknowledges saved Agent layers once even when tool history was lost and the user later removes them", async () => {
    const taskId = randomUUID();
    const toolCallId = "layers";
    const userId = "test-user-id";
    await db.insert(generationTasks).values({
      id: taskId,
      projectId,
      userId,
      type: "image_generate",
      source: "agent",
      status: "succeeded",
      provider: "apimart",
      providerModel: "seedream-5-pro",
      reservedMicroUsd: 1,
      idempotencyKey: `agent:${runId}:${toolCallId}`,
      requestPayload: {
        operation: "decompose",
        payload: { imageUrl: "https://img.berryon.ai/source.webp" },
        metadata: { agent: { runId, toolCallId, toolName: "decompose_image" } },
      },
      results: [0, 1].map((layerIndex) => ({
        mediaId: randomUUID(),
        mediaType: "image" as const,
        url: `https://img.berryon.ai/${layerIndex}.webp`,
        layerMetadata: {
          layerType: layerIndex === 0 ? ("background" as const) : ("subject" as const),
          layerIndex,
          bbox: { x: 0, y: 0, w: 1, h: 1 },
        },
      })),
    });
    const rootId = `shape:decompose-result-${taskId}`;
    const layerIds = [0, 1].map((i) => `shape:decompose-layer-${taskId}-${i}`);
    const app = new Hono().route("/actions", actionsRoute);
    const ack = async (shapeIds: string[], action = "create", call = toolCallId, id = taskId) =>
      (
        await app.request("/actions/ack", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId,
            runId,
            toolCallId: call,
            success: true,
            canvasChange: { action, shapeIds, taskId: id },
          }),
        })
      ).status;
    const discover = async () =>
      (
        await browseGenerationTasks({
          userId,
          projectId,
          size: 20,
          cursor: null,
          unappliedAgentDecompositions: true,
        })
      ).tasks.map((t) => t.id);
    expect(await ack([rootId])).toBe(400);
    expect(await discover()).toEqual([taskId]);
    await db
      .update(projects)
      .set({
        canvasData: {
          document: {
            store: {
              "document:document": { meta: { appliedDecomposeTasks: [taskId] } },
            },
          },
        },
      })
      .where(eq(projects.id, projectId));
    expect(await ack([rootId], "delete")).toBe(400);
    expect(await ack([rootId], "create", "unrelated")).toBe(400);
    expect(await ack([rootId], "create", toolCallId, randomUUID())).toBe(400);
    expect(await ack(["shape:unrelated"])).toBe(400);
    expect(await ack([layerIds[0]])).toBe(400);
    expect(await ack([layerIds[0], layerIds[0]])).toBe(400);
    expect(await ack(layerIds, "update")).toBe(200);
    expect(await ack([rootId])).toBe(200);
    await db.update(projects).set({ canvasData: [] }).where(eq(projects.id, projectId));
    expect(await discover()).toEqual([]);
    expect(
      await db
        .select()
        .from(agentEvents)
        .where(and(eq(agentEvents.runId, runId), eq(agentEvents.type, "canvas_change"))),
    ).toHaveLength(1);
  });
});
