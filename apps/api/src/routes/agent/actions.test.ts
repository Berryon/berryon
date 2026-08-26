import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentEvents, agentRuns } from "../../db/schema";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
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
    await cleanupDatabase();
    const user = await createTestUser({ id: "test-user-id", credits: 1000 });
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

  it("records success and a canvas change only after the client confirms persistence", async () => {
    const app = new Hono().route("/actions", actionsRoute);
    const body = { runId, projectId, toolCallId: "tool-move", success: true };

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
    });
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
});
