import type Anthropic from "@anthropic-ai/sdk";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, getDb } from "../../db";
import { agentEvents, agentMessages, agentRuns, agentSteps } from "../../db/schema";
import { createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { runAgentRuntime } from "./agent-runtime";

function createFinalMessage() {
  return {
    id: "msg-finalization",
    type: "message",
    role: "assistant",
    model: "claude-sonnet-4-6",
    content: [{ type: "text", text: "<message>Finalized.</message>" }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 4, output_tokens: 5 },
    container: null,
  };
}

function createTextResponseStream() {
  return {
    abort: vi.fn(),
    finalMessage: vi.fn().mockResolvedValue(createFinalMessage()),
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "content_block_delta" as const,
        index: 0,
        delta: { type: "text_delta" as const, text: "<message>Finalized.</message>" },
      };
      yield { type: "message_delta" as const, delta: { stop_reason: "end_turn" } };
    },
  };
}

function createRunDeletingResponseStream(runId: string, userMessageId: string) {
  return {
    ...createTextResponseStream(),
    finalMessage: vi.fn(async () => {
      await db.transaction(async (tx) => {
        await tx.delete(agentRuns).where(eq(agentRuns.id, runId));
        await tx.delete(agentMessages).where(eq(agentMessages.id, userMessageId));
      });
      return createFinalMessage();
    }),
  };
}

describe("agent runtime finalization", () => {
  let projectId = "";

  beforeEach(async () => {
    await cleanupDatabase();
    const user = await createTestUser({ id: "test-user-id", credits: 1000 });
    projectId = (await createTestProject(user.id)).id;
  });

  it("does not reclassify a finalized run when terminal done delivery fails", async () => {
    const [userMessage] = await db
      .insert(agentMessages)
      .values({
        projectId,
        userId: "test-user-id",
        role: "user",
        content: [{ type: "text", content: "Finish the response" }],
      })
      .returning({ id: agentMessages.id });
    const [run] = await db
      .insert(agentRuns)
      .values({
        projectId,
        userId: "test-user-id",
        userMessageId: userMessage.id,
        model: "claude-sonnet-4-6",
      })
      .returning({ id: agentRuns.id });
    const client = {
      messages: { stream: vi.fn(() => createTextResponseStream()) },
    } as unknown as Anthropic;
    const writeSSE = vi.fn(async (event: { event: string; data: string }) => {
      if (event.event === "done") throw new Error("terminal transport closed");
    });
    const { aiService } = createMockServices();

    await runAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      client,
      modelName: "claude-sonnet-4-6",
      systemBlocks: [],
      initialMessages: [{ role: "user", content: "Finish the response" }],
      tools: [],
      runId: run.id,
      userMessageId: userMessage.id,
      projectId,
      userId: "test-user-id",
      userMessage: "Finish the response",
      aiService,
    });

    const [persistedRun] = await db
      .select({
        status: agentRuns.status,
        userMessageId: agentRuns.userMessageId,
        assistantMessageId: agentRuns.assistantMessageId,
      })
      .from(agentRuns)
      .where(eq(agentRuns.id, run.id));
    const assistantMessages = await db
      .select({ id: agentMessages.id })
      .from(agentMessages)
      .where(eq(agentMessages.role, "assistant"));
    const events = await db
      .select({ type: agentEvents.type })
      .from(agentEvents)
      .where(eq(agentEvents.runId, run.id));

    expect(persistedRun).toEqual({
      status: "completed",
      userMessageId: userMessage.id,
      assistantMessageId: assistantMessages[0]?.id,
    });
    expect(assistantMessages).toHaveLength(1);
    expect(events.map((event) => event.type)).toEqual(["text_segment"]);
    expect(writeSSE.mock.calls.map(([event]) => event.event)).not.toContain("error");
  });

  it("rolls back the assistant message when the run disappears before finalization", async () => {
    const [userMessage] = await db
      .insert(agentMessages)
      .values({
        projectId,
        userId: "test-user-id",
        role: "user",
        content: [{ type: "text", content: "Finish after history is cleared" }],
      })
      .returning({ id: agentMessages.id });
    const [run] = await db
      .insert(agentRuns)
      .values({
        projectId,
        userId: "test-user-id",
        userMessageId: userMessage.id,
        model: "claude-sonnet-4-6",
      })
      .returning({ id: agentRuns.id });
    const client = {
      messages: { stream: vi.fn(() => createTextResponseStream()) },
    } as unknown as Anthropic;
    const { aiService } = createMockServices();
    const writeSSE = vi.fn();
    const database = getDb();
    const originalTransaction = database.transaction.bind(database);
    const transactionSpy = vi
      .spyOn(database, "transaction")
      .mockImplementationOnce(async (transaction, config) => {
        await db.delete(agentRuns).where(eq(agentRuns.id, run.id));
        await db.delete(agentMessages).where(eq(agentMessages.id, userMessage.id));
        return originalTransaction(transaction, config);
      });

    try {
      await expect(
        runAgentRuntime({
          stream: { aborted: false, onAbort: vi.fn(), writeSSE },
          client,
          modelName: "claude-sonnet-4-6",
          systemBlocks: [],
          initialMessages: [{ role: "user", content: "Finish after history is cleared" }],
          tools: [],
          runId: run.id,
          userMessageId: userMessage.id,
          projectId,
          userId: "test-user-id",
          userMessage: "Finish after history is cleared",
          aiService,
        }),
      ).resolves.toBeUndefined();
    } finally {
      transactionSpy.mockRestore();
    }

    const [persistedRuns, assistantMessages, events] = await Promise.all([
      db.select({ id: agentRuns.id }).from(agentRuns).where(eq(agentRuns.id, run.id)),
      db
        .select({ id: agentMessages.id })
        .from(agentMessages)
        .where(eq(agentMessages.role, "assistant")),
      db.select({ type: agentEvents.type }).from(agentEvents).where(eq(agentEvents.runId, run.id)),
    ]);

    expect(persistedRuns).toHaveLength(0);
    expect(assistantMessages).toHaveLength(0);
    expect(events).toHaveLength(0);
    expect(writeSSE.mock.calls.map(([event]) => event.event)).not.toContain("error");
  });

  it("stops quietly when the run disappears before turn persistence", async () => {
    const [userMessage] = await db
      .insert(agentMessages)
      .values({
        projectId,
        userId: "test-user-id",
        role: "user",
        content: [{ type: "text", content: "Clear history before persistence" }],
      })
      .returning({ id: agentMessages.id });
    const [run] = await db
      .insert(agentRuns)
      .values({
        projectId,
        userId: "test-user-id",
        userMessageId: userMessage.id,
        model: "claude-sonnet-4-6",
      })
      .returning({ id: agentRuns.id });
    const client = {
      messages: { stream: vi.fn(() => createRunDeletingResponseStream(run.id, userMessage.id)) },
    } as unknown as Anthropic;
    const { aiService } = createMockServices();
    const writeSSE = vi.fn();

    await expect(
      runAgentRuntime({
        stream: { aborted: false, onAbort: vi.fn(), writeSSE },
        client,
        modelName: "claude-sonnet-4-6",
        systemBlocks: [],
        initialMessages: [{ role: "user", content: "Clear history before persistence" }],
        tools: [],
        runId: run.id,
        userMessageId: userMessage.id,
        projectId,
        userId: "test-user-id",
        userMessage: "Clear history before persistence",
        aiService,
      }),
    ).resolves.toBeUndefined();

    const [persistedRuns, assistantMessages, events, steps] = await Promise.all([
      db.select({ id: agentRuns.id }).from(agentRuns).where(eq(agentRuns.id, run.id)),
      db
        .select({ id: agentMessages.id })
        .from(agentMessages)
        .where(eq(agentMessages.role, "assistant")),
      db.select({ id: agentEvents.id }).from(agentEvents).where(eq(agentEvents.runId, run.id)),
      db.select({ id: agentSteps.id }).from(agentSteps).where(eq(agentSteps.runId, run.id)),
    ]);

    expect(persistedRuns).toHaveLength(0);
    expect(assistantMessages).toHaveLength(0);
    expect(events).toHaveLength(0);
    expect(steps).toHaveLength(0);
    expect(writeSSE.mock.calls.map(([event]) => event.event)).not.toContain("error");
  });
});
