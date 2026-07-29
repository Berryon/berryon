/**
 * Agent Messages Route Tests
 * Tests for GET and DELETE /api/agent/messages
 */

import {
  type AgentMessageSegment,
  agentDisplayEventFixtures,
  agentDisplayMessageFixtures,
  agentMessageSegmentSchema,
} from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { agentEvents, agentRuns, agentSteps } from "../../db/schema";
import { ProjectAgentMemoryRepository } from "../../lib/project-agent-memory-repository";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import eventsRoute from "./events";

// Mock the mock-session module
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

import messagesRoute from "./messages";

function createTestApp() {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ aiService, r2Service }));
  app.route("/messages", messagesRoute);
  app.route("/events", eventsRoute);
  return app;
}

async function insertMessage(projectId: string, userId: string, role: string, content: string) {
  const db = getDb();
  const segments = JSON.stringify([{ type: "text", content }]);
  await db.execute(sql`
    INSERT INTO "agent_messages" (project_id, user_id, role, content, created_at)
    VALUES (${projectId}, ${userId}, ${role}, ${segments}::jsonb, NOW())
  `);
}

async function insertMessageSegments(
  projectId: string,
  userId: string,
  role: string,
  segments: AgentMessageSegment[],
) {
  const db = getDb();
  await db.execute(sql`
    INSERT INTO "agent_messages" (project_id, user_id, role, content, created_at)
    VALUES (${projectId}, ${userId}, ${role}, ${JSON.stringify(segments)}::jsonb, NOW())
  `);
}

async function insertRuntimeHistory(projectId: string, userId: string) {
  const db = getDb();
  const [run] = await db
    .insert(agentRuns)
    .values({
      projectId,
      userId,
      status: "completed",
      model: "MiniMax-M2.7",
    })
    .returning();

  await db.insert(agentEvents).values({
    runId: run.id,
    projectId,
    userId,
    type: "confirmation_request",
    payload: agentDisplayEventFixtures.confirmationRequest.payload,
  });

  await db.insert(agentSteps).values({
    runId: run.id,
    turnIndex: 0,
    provider: "anthropic",
    model: "MiniMax-M2.7",
    responseContent: [{ type: "text", text: "<message>Done.</message>" }],
    stopReason: "end_turn",
  });

  return run;
}

async function countRuntimeRows(projectId: string, userId: string) {
  const db = getDb();
  const runs = await db
    .select({ id: agentRuns.id })
    .from(agentRuns)
    .where(and(eq(agentRuns.projectId, projectId), eq(agentRuns.userId, userId)));
  const events = await db
    .select({ id: agentEvents.id })
    .from(agentEvents)
    .where(and(eq(agentEvents.projectId, projectId), eq(agentEvents.userId, userId)));
  const steps = await db
    .select({ id: agentSteps.id })
    .from(agentSteps)
    .innerJoin(agentRuns, eq(agentSteps.runId, agentRuns.id))
    .where(and(eq(agentRuns.projectId, projectId), eq(agentRuns.userId, userId)));

  return { runs: runs.length, events: events.length, steps: steps.length };
}

describe("Agent Messages Route", () => {
  let testUser: { id: string };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    testUser = await createTestUser({ id: "test-user-id", credits: 1000 });
    testProject = await createTestProject(testUser.id);
  });

  describe("GET /messages", () => {
    it("should return empty array for project with no messages", async () => {
      const app = createTestApp();
      const res = await app.request(`/messages?projectId=${testProject.id}`);
      expect(res.status).toBe(200);

      const json = (await res.json()) as { success: boolean; data: { messages: unknown[] } };
      expect(json.success).toBe(true);
      expect(json.data.messages).toEqual([]);
    });

    it("should return messages in chronological order", async () => {
      await insertMessage(testProject.id, testUser.id, "user", "Hello");
      await insertMessage(testProject.id, testUser.id, "assistant", "Hi there!");
      await insertMessage(testProject.id, testUser.id, "user", "Help me");

      const app = createTestApp();
      const res = await app.request(`/messages?projectId=${testProject.id}`);
      expect(res.status).toBe(200);

      const json = (await res.json()) as {
        success: boolean;
        data: {
          messages: Array<{ role: string; content: Array<{ type: string; content: string }> }>;
        };
      };
      expect(json.data.messages).toHaveLength(3);
      expect(json.data.messages[0].role).toBe("user");
      expect(json.data.messages[0].content).toEqual([{ type: "text", content: "Hello" }]);
      expect(json.data.messages[1].role).toBe("assistant");
      expect(json.data.messages[2].content).toEqual([{ type: "text", content: "Help me" }]);
    });

    it("returns persisted generation task message segments unchanged and schema-valid", async () => {
      const segments = agentDisplayMessageFixtures.imageGenerationSucceeded;
      await insertMessageSegments(testProject.id, testUser.id, "assistant", segments);

      const app = createTestApp();
      const res = await app.request(`/messages?projectId=${testProject.id}`);
      expect(res.status).toBe(200);

      const json = (await res.json()) as {
        success: boolean;
        data: {
          messages: Array<{ role: string; content: AgentMessageSegment[] }>;
        };
      };
      expect(json.data.messages).toHaveLength(1);
      expect(json.data.messages[0].content).toEqual(segments);
      for (const segment of json.data.messages[0].content) {
        expect(() => agentMessageSegmentSchema.parse(segment)).not.toThrow();
      }
    });

    it("hides legacy assistant text that claimed a server generation task", async () => {
      await insertMessageSegments(testProject.id, testUser.id, "assistant", [
        { type: "text", content: "Starting generation." },
        {
          type: "text",
          content: "[Generation task fake-id] image status=queued",
        },
      ]);

      const res = await createTestApp().request(`/messages?projectId=${testProject.id}`);
      const json = (await res.json()) as {
        data: { messages: Array<{ content: AgentMessageSegment[] }> };
      };

      expect(json.data.messages[0].content).toEqual([
        { type: "text", content: "Starting generation." },
      ]);
    });

    it("should return 401 when not authenticated", async () => {
      const { getSessionOrMock } = await import("../../lib/mock-session");
      (getSessionOrMock as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);

      const app = createTestApp();
      const res = await app.request(`/messages?projectId=${testProject.id}`);
      expect(res.status).toBe(401);
    });

    it("should return 400 for missing projectId", async () => {
      const app = createTestApp();
      const res = await app.request("/messages");
      expect(res.status).toBe(400);
    });

    it("should return 403 for project owned by another user", async () => {
      const otherUser = await createTestUser({ id: "other-user-id" });
      const otherProject = await createTestProject(otherUser.id);

      const app = createTestApp();
      const res = await app.request(`/messages?projectId=${otherProject.id}`);
      expect(res.status).toBe(403);
    });
  });

  describe("DELETE /messages", () => {
    it("should delete all messages for a project", async () => {
      await insertMessage(testProject.id, testUser.id, "user", "Hello");
      await insertMessage(testProject.id, testUser.id, "assistant", "Hi");

      const app = createTestApp();
      const res = await app.request(`/messages?projectId=${testProject.id}`, {
        method: "DELETE",
      });
      expect(res.status).toBe(200);

      const json = (await res.json()) as { success: boolean; data: { deleted: number } };
      expect(json.data.deleted).toBe(2);

      // Verify messages are gone
      const getRes = await app.request(`/messages?projectId=${testProject.id}`);
      const getJson = (await getRes.json()) as {
        success: boolean;
        data: { messages: unknown[] };
      };
      expect(getJson.data.messages).toHaveLength(0);
    });

    it("also clears persisted runtime events so reload cannot rehydrate stale cards", async () => {
      await insertMessage(testProject.id, testUser.id, "user", "Hello");
      await insertRuntimeHistory(testProject.id, testUser.id);
      const memoryRepository = new ProjectAgentMemoryRepository(getDb());
      await memoryRepository.upsert({
        projectId: testProject.id,
        content: {
          summary: "An old campaign",
          decisions: [],
          constraints: ["Keep the old direction"],
          openLoops: [],
        },
        updatedThroughMessageId: null,
        expectedRevision: 0,
      });
      expect(await countRuntimeRows(testProject.id, testUser.id)).toEqual({
        runs: 1,
        events: 1,
        steps: 1,
      });

      const app = createTestApp();
      const res = await app.request(`/messages?projectId=${testProject.id}`, {
        method: "DELETE",
      });
      expect(res.status).toBe(200);

      const json = (await res.json()) as {
        success: boolean;
        data: { deleted: number; deletedRuns: number };
      };
      expect(json.data).toEqual({ deleted: 1, deletedRuns: 1 });

      const eventsRes = await app.request(`/events?projectId=${testProject.id}`);
      const eventsJson = (await eventsRes.json()) as {
        success: boolean;
        data: { events: unknown[] };
      };
      expect(eventsRes.status).toBe(200);
      expect(eventsJson.data.events).toEqual([]);
      expect(await countRuntimeRows(testProject.id, testUser.id)).toEqual({
        runs: 0,
        events: 0,
        steps: 0,
      });
      expect(await memoryRepository.read(testProject.id)).toBeNull();
    });

    it("should return 0 deleted for project with no messages", async () => {
      const app = createTestApp();
      const res = await app.request(`/messages?projectId=${testProject.id}`, {
        method: "DELETE",
      });
      expect(res.status).toBe(200);

      const json = (await res.json()) as { success: boolean; data: { deleted: number } };
      expect(json.data.deleted).toBe(0);
    });

    it("should return 401 when not authenticated", async () => {
      const { getSessionOrMock } = await import("../../lib/mock-session");
      (getSessionOrMock as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);

      const app = createTestApp();
      const res = await app.request(`/messages?projectId=${testProject.id}`, {
        method: "DELETE",
      });
      expect(res.status).toBe(401);
    });

    it("should return 403 for project owned by another user", async () => {
      const otherUser = await createTestUser({ id: "other-user-id" });
      const otherProject = await createTestProject(otherUser.id);

      const app = createTestApp();
      const res = await app.request(`/messages?projectId=${otherProject.id}`, {
        method: "DELETE",
      });
      expect(res.status).toBe(403);
    });
  });
});
