/**
 * Agent Messages Route Tests
 * Tests for GET and DELETE /api/agent/messages
 */

import {
  type AgentMessageSegment,
  agentDisplayMessageFixtures,
  agentMessageSegmentSchema,
} from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { agentEvents, agentRuns, agentSteps } from "../../db/schema";
import { agentChatRateLimit } from "../../lib/agent-chat-rate-limit";
import { ProjectAgentMemoryRepository } from "../../lib/project-agent-memory-repository";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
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

async function insertMessagesInRange(projectId: string, userId: string, count: number) {
  const db = getDb();
  await db.execute(sql`
    INSERT INTO "agent_messages" (project_id, user_id, role, content, created_at)
    SELECT
      ${projectId},
      ${userId},
      'user',
      jsonb_build_array(
        jsonb_build_object(
          'type',
          'text',
          'content',
          'Message ' || lpad(sequence::text, 2, '0')
        )
      ),
      TIMESTAMPTZ '2026-01-01 00:00:00+00' + sequence * INTERVAL '1 second'
    FROM generate_series(0, ${count - 1}) AS sequence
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
    type: "suggestion",
    payload: { text: "Continue refining the result." },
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
    testUser = await createTestUser({ id: "test-user-id", balanceMicroUsd: 10_000_000 });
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

    it("returns the newest page by default with cursor metadata", async () => {
      await insertMessagesInRange(testProject.id, testUser.id, 45);

      const app = createTestApp();
      const res = await app.request(`/messages?projectId=${testProject.id}`);
      expect(res.status).toBe(200);

      const json = (await res.json()) as {
        success: boolean;
        data: {
          messages: Array<{ content: Array<{ content: string }> }>;
          nextCursor: { createdAt: string; id: string } | null;
          hasMore: boolean;
        };
      };
      expect(json.data.messages).toHaveLength(20);
      expect(json.data.hasMore).toBe(true);
      expect(json.data.nextCursor).toEqual({
        createdAt: expect.any(String),
        id: expect.any(String),
      });
      expect(json.data.messages[0]!.content).toEqual([{ type: "text", content: "Message 25" }]);
      expect(json.data.messages.at(-1)!.content).toEqual([{ type: "text", content: "Message 44" }]);
    });

    it("pages backward through older messages using the returned cursor", async () => {
      await insertMessagesInRange(testProject.id, testUser.id, 45);

      const app = createTestApp();
      const firstJson = (await (
        await app.request(`/messages?projectId=${testProject.id}`)
      ).json()) as {
        data: {
          messages: Array<{ content: Array<{ content: string }> }>;
          nextCursor: { createdAt: string; id: string } | null;
        };
      };

      const cursor = encodeURIComponent(JSON.stringify(firstJson.data.nextCursor));
      const olderRes = await app.request(
        `/messages?projectId=${testProject.id}&direction=older&cursor=${cursor}`,
      );
      expect(olderRes.status).toBe(200);
      const olderJson = (await olderRes.json()) as {
        data: {
          messages: Array<{ content: Array<{ content: string }> }>;
          nextCursor: { createdAt: string; id: string } | null;
          hasMore: boolean;
        };
      };

      expect(olderJson.data.messages).toHaveLength(20);
      expect(olderJson.data.hasMore).toBe(true);
      expect(olderJson.data.messages[0]!.content).toEqual([
        { type: "text", content: "Message 05" },
      ]);
      expect(olderJson.data.messages.at(-1)!.content).toEqual([
        { type: "text", content: "Message 24" },
      ]);

      const olderCursor = encodeURIComponent(JSON.stringify(olderJson.data.nextCursor));
      const lastRes = await app.request(
        `/messages?projectId=${testProject.id}&direction=older&cursor=${olderCursor}`,
      );
      const lastJson = (await lastRes.json()) as {
        data: {
          messages: Array<{ content: Array<{ content: string }> }>;
          nextCursor: { createdAt: string; id: string } | null;
          hasMore: boolean;
        };
      };

      expect(lastJson.data.messages).toHaveLength(5);
      expect(lastJson.data.hasMore).toBe(false);
      expect(lastJson.data.nextCursor).toBeNull();
      expect(lastJson.data.messages[0]!.content).toEqual([{ type: "text", content: "Message 00" }]);
      expect(lastJson.data.messages.at(-1)!.content).toEqual([
        { type: "text", content: "Message 04" },
      ]);
    });

    it("pages forward through newer messages from a cursor", async () => {
      await insertMessagesInRange(testProject.id, testUser.id, 30);

      const app = createTestApp();
      const firstJson = (await (
        await app.request(`/messages?projectId=${testProject.id}`)
      ).json()) as {
        data: {
          messages: Array<{ id: string; createdAt: string; content: Array<{ content: string }> }>;
        };
      };
      const cursorMessage = firstJson.data.messages[5]!;
      const cursor = encodeURIComponent(
        JSON.stringify({ createdAt: cursorMessage.createdAt, id: cursorMessage.id }),
      );

      const res = await app.request(
        `/messages?projectId=${testProject.id}&direction=newer&cursor=${cursor}`,
      );
      expect(res.status).toBe(200);

      const json = (await res.json()) as {
        data: {
          messages: Array<{ id: string; content: Array<{ content: string }> }>;
          nextCursor: unknown;
          hasMore: boolean;
        };
      };
      expect(json.data.messages).toHaveLength(14);
      expect(json.data.hasMore).toBe(false);
      expect(json.data.nextCursor).toBeNull();
      expect(json.data.messages[0]!.id).toBe(firstJson.data.messages[6]!.id);
      expect(json.data.messages[0]!.content).toEqual([{ type: "text", content: "Message 16" }]);
      expect(json.data.messages.at(-1)!.content).toEqual([{ type: "text", content: "Message 29" }]);
    });

    it("rejects invalid cursors and out-of-range limits", async () => {
      const app = createTestApp();
      const base = `/messages?projectId=${testProject.id}`;

      expect((await app.request(`${base}&cursor=not-json`)).status).toBe(400);
      expect(
        (
          await app.request(
            `${base}&direction=older&cursor=${encodeURIComponent(
              JSON.stringify({ createdAt: "nope", id: "not-a-uuid" }),
            )}`,
          )
        ).status,
      ).toBe(400);
      expect((await app.request(`${base}&limit=0`)).status).toBe(400);
      expect((await app.request(`${base}&limit=51`)).status).toBe(400);
      expect((await app.request(`${base}&direction=sideways`)).status).toBe(400);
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
    it("retains the hourly limit when the user clears the conversation", async () => {
      await getDb().execute(sql`insert into agent_runs (user_id, project_id)
        select ${testUser.id}, ${testProject.id} from generate_series(1,30)`);
      const app = createTestApp();
      expect(
        (await app.request(`/messages?projectId=${testProject.id}`, { method: "DELETE" })).status,
      ).toBe(200);
      expect(await agentChatRateLimit(testUser.id)).not.toBeNull();
      expect(await countRuntimeRows(testProject.id, testUser.id)).toMatchObject({ runs: 0 });
    });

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
