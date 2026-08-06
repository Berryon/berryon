import { type AgentEvent, agentDisplayEventFixtures, agentEventSchema } from "@repo/shared";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentEvents, agentRuns } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import eventsRoute from "./events";

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: {
      id: "test-user-id",
      name: "Test User",
      email: "test@example.com",
    },
    session: { id: "test-session-id" },
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

function createTestApp() {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ aiService, r2Service }));
  app.route("/events", eventsRoute);
  return app;
}

async function createAgentRun(projectId: string, userId: string) {
  const [run] = await db
    .insert(agentRuns)
    .values({
      projectId,
      userId,
      status: "completed",
      model: "claude-sonnet-4-6",
    })
    .returning();
  return run;
}

async function createAgentEvent(input: {
  runId: string;
  projectId: string;
  userId: string;
  type: AgentEvent["type"];
  payload: AgentEvent["payload"];
}) {
  const [event] = await db.insert(agentEvents).values(input).returning();
  return event;
}

describe("Agent Events Route", () => {
  let testUser: { id: string };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    testUser = await createTestUser({ id: "test-user-id", credits: 1000 });
    testProject = await createTestProject(testUser.id);
  });

  it("returns project events as AgentEvent-compatible records", async () => {
    const run = await createAgentRun(testProject.id, testUser.id);
    await createAgentEvent({
      runId: run.id,
      projectId: testProject.id,
      userId: testUser.id,
      type: "text_segment",
      payload: { role: "assistant", text: "Starting", segmentId: "seg-1" },
    });
    await createAgentEvent({
      runId: run.id,
      projectId: testProject.id,
      userId: testUser.id,
      type: "text_segment",
      payload: { role: "assistant", text: "[Generation task fake-id] image status=queued" },
    });
    await createAgentEvent({
      runId: run.id,
      projectId: testProject.id,
      userId: testUser.id,
      type: "media_result",
      payload: {
        mediaType: "image",
        url: "https://cdn.berryon.art/result.webp",
        taskId: "task-1",
      },
    });

    const app = createTestApp();
    const res = await app.request(`/events?projectId=${testProject.id}`);
    expect(res.status).toBe(200);

    const json = (await res.json()) as {
      success: boolean;
      data: { events: Array<{ runId: string; type: string; payload: unknown }> };
    };
    expect(json.success).toBe(true);
    expect(json.data.events).toHaveLength(2);
    expect(json.data.events[0]).toMatchObject({
      runId: run.id,
      type: "text_segment",
      payload: { role: "assistant", text: "Starting", segmentId: "seg-1" },
    });
    expect(json.data.events[1]).toMatchObject({
      runId: run.id,
      type: "media_result",
      payload: {
        mediaType: "image",
        url: "https://cdn.berryon.art/result.webp",
        taskId: "task-1",
      },
    });
    expect(JSON.stringify(json.data.events)).not.toContain("fake-id");
    for (const event of json.data.events) {
      expect(() => agentEventSchema.parse(event)).not.toThrow();
    }
  });

  it("returns confirmation request events as schema-valid display contract data", async () => {
    const run = await createAgentRun(testProject.id, testUser.id);
    await createAgentEvent({
      runId: run.id,
      projectId: testProject.id,
      userId: testUser.id,
      type: "confirmation_request",
      payload: agentDisplayEventFixtures.confirmationRequest.payload,
    });

    const app = createTestApp();
    const res = await app.request(`/events?projectId=${testProject.id}`);
    expect(res.status).toBe(200);

    const json = (await res.json()) as {
      success: boolean;
      data: { events: AgentEvent[] };
    };
    expect(json.data.events).toHaveLength(1);
    expect(json.data.events[0]).toMatchObject({
      type: "confirmation_request",
      payload: {
        confirmationId: agentDisplayEventFixtures.confirmationRequest.payload.confirmationId,
        status: "pending",
      },
    });
    expect(() => agentEventSchema.parse(json.data.events[0])).not.toThrow();
  });

  it("returns repeated canvas action events without collapsing the raw event stream", async () => {
    const run = await createAgentRun(testProject.id, testUser.id);
    for (const event of agentDisplayEventFixtures.repeatedCanvasActions) {
      await createAgentEvent({
        runId: run.id,
        projectId: testProject.id,
        userId: testUser.id,
        type: event.type,
        payload: event.payload,
      });
    }

    const app = createTestApp();
    const res = await app.request(`/events?projectId=${testProject.id}`);
    expect(res.status).toBe(200);

    const json = (await res.json()) as {
      success: boolean;
      data: { events: AgentEvent[] };
    };
    expect(json.data.events).toHaveLength(agentDisplayEventFixtures.repeatedCanvasActions.length);
    expect(json.data.events.map((event) => event.type)).toEqual([
      "canvas_change",
      "canvas_change",
      "canvas_change",
    ]);
    for (const event of json.data.events) {
      expect(() => agentEventSchema.parse(event)).not.toThrow();
    }
  });

  it("can return raw tool call events for audit without requiring message rendering", async () => {
    const run = await createAgentRun(testProject.id, testUser.id);
    await createAgentEvent({
      runId: run.id,
      projectId: testProject.id,
      userId: testUser.id,
      type: "tool_call",
      payload: agentDisplayEventFixtures.rawToolCall.payload,
    });

    const app = createTestApp();
    const res = await app.request(`/events?runId=${run.id}`);
    expect(res.status).toBe(200);

    const json = (await res.json()) as {
      success: boolean;
      data: { events: AgentEvent[] };
    };
    expect(json.data.events).toHaveLength(1);
    expect(json.data.events[0]).toMatchObject({
      type: "tool_call",
      payload: {
        toolCallId: agentDisplayEventFixtures.rawToolCall.payload.toolCallId,
        toolName: "arrange_shapes",
      },
    });
    expect(() => agentEventSchema.parse(json.data.events[0])).not.toThrow();
  });

  it("returns only events for the requested run", async () => {
    const firstRun = await createAgentRun(testProject.id, testUser.id);
    const secondRun = await createAgentRun(testProject.id, testUser.id);
    await createAgentEvent({
      runId: firstRun.id,
      projectId: testProject.id,
      userId: testUser.id,
      type: "text_segment",
      payload: { role: "assistant", text: "First run" },
    });
    await createAgentEvent({
      runId: secondRun.id,
      projectId: testProject.id,
      userId: testUser.id,
      type: "text_segment",
      payload: { role: "assistant", text: "Second run" },
    });

    const app = createTestApp();
    const res = await app.request(`/events?runId=${secondRun.id}`);
    expect(res.status).toBe(200);

    const json = (await res.json()) as {
      success: boolean;
      data: { events: Array<{ runId: string; payload: { text: string } }> };
    };
    expect(json.data.events).toHaveLength(1);
    expect(json.data.events[0].runId).toBe(secondRun.id);
    expect(json.data.events[0].payload.text).toBe("Second run");
  });

  it("returns only the latest run's events when querying by project", async () => {
    const [firstRun] = await db
      .insert(agentRuns)
      .values({
        projectId: testProject.id,
        userId: testUser.id,
        status: "completed",
        model: "claude-sonnet-4-6",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      })
      .returning();
    const [secondRun] = await db
      .insert(agentRuns)
      .values({
        projectId: testProject.id,
        userId: testUser.id,
        status: "completed",
        model: "claude-sonnet-4-6",
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
      })
      .returning();
    await createAgentEvent({
      runId: firstRun.id,
      projectId: testProject.id,
      userId: testUser.id,
      type: "text_segment",
      payload: { role: "assistant", text: "First run" },
    });
    await createAgentEvent({
      runId: secondRun.id,
      projectId: testProject.id,
      userId: testUser.id,
      type: "text_segment",
      payload: { role: "assistant", text: "Second run" },
    });

    const app = createTestApp();
    const res = await app.request(`/events?projectId=${testProject.id}`);
    expect(res.status).toBe(200);

    const json = (await res.json()) as {
      success: boolean;
      data: { events: Array<{ runId: string; payload: { text: string } }> };
    };
    expect(json.data.events).toHaveLength(1);
    expect(json.data.events[0].runId).toBe(secondRun.id);
    expect(json.data.events[0].payload.text).toBe("Second run");
  });

  it("rejects missing, ambiguous, unauthorized, and foreign access", async () => {
    const app = createTestApp();
    expect((await app.request("/events")).status).toBe(400);
    expect(
      (await app.request(`/events?projectId=${testProject.id}&runId=${testProject.id}`)).status,
    ).toBe(400);

    const { getSessionOrMock } = await import("../../lib/mock-session");
    (getSessionOrMock as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    expect((await app.request(`/events?projectId=${testProject.id}`)).status).toBe(401);

    const otherUser = await createTestUser({ id: "other-user-id" });
    const otherProject = await createTestProject(otherUser.id);
    expect((await app.request(`/events?projectId=${otherProject.id}`)).status).toBe(403);
  });
});
