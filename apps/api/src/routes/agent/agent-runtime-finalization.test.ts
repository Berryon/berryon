import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, getDb } from "../../db";
import { agentEvents, agentMessages, agentRuns, agentSteps } from "../../db/schema";
import type {
  AgentModelAdapter,
  AgentModelCompletion,
  AgentModelSessionRequest,
} from "../../lib/agent-model/types";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { runAgentRuntime } from "./agent-runtime";
import { classifyStep } from "./output-review.test-support";

function createCompletion(): AgentModelCompletion {
  return {
    finishReason: "stop",
    providerFinishReason: "end_turn",
    toolCalls: [],
    usage: { inputTokens: 4, outputTokens: 5 },
    requestHash: "a".repeat(64),
    timing: { firstChunkMs: 1, totalMs: 2 },
  };
}

function createTextAdapter(beforeFinal?: () => Promise<void>): AgentModelAdapter {
  return {
    identity: { provider: "test", protocol: "test", model: "test-model" },
    createSession: () => ({
      streamTurn: () => ({
        final: vi.fn(async () => {
          await beforeFinal?.();
          return createCompletion();
        }),
        [Symbol.asyncIterator]: async function* () {
          yield { type: "text_delta" as const, text: "<message>Finalized.</message>" };
        },
      }),
    }),
  };
}

function createRequest(message: string): AgentModelSessionRequest {
  return {
    system: [],
    initialMessages: [{ role: "user", content: message }],
    tools: [],
    maxOutputTokens: 8192,
    disableParallelToolCalls: false,
  };
}

function createRunDeletingAdapter(runId: string, userMessageId: string): AgentModelAdapter {
  return createTextAdapter(async () => {
    await db.transaction(async (tx) => {
      await tx.delete(agentRuns).where(eq(agentRuns.id, runId));
      await tx.delete(agentMessages).where(eq(agentMessages.id, userMessageId));
    });
  });
}

describe("agent runtime finalization", () => {
  let projectId = "";

  beforeEach(async () => {
    const user = await createTestUser({ id: "test-user-id", balanceMicroUsd: 10_000_000 });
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
    const writeSSE = vi.fn(async (event: { event: string; data: string }) => {
      if (event.event === "done") throw new Error("terminal transport closed");
    });
    const { aiService } = createMockServices();

    await runAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      adapter: createTextAdapter(),
      request: createRequest("Finish the response"),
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

  it("emits run_started as the first SSE event with run id and model", async () => {
    const [userMessage] = await db
      .insert(agentMessages)
      .values({
        projectId,
        userId: "test-user-id",
        role: "user",
        content: [{ type: "text", content: "Start a run" }],
      })
      .returning({ id: agentMessages.id });
    const [run] = await db
      .insert(agentRuns)
      .values({
        projectId,
        userId: "test-user-id",
        userMessageId: userMessage.id,
        model: "test-model",
      })
      .returning({ id: agentRuns.id });
    const writeSSE = vi.fn();
    const { aiService } = createMockServices();

    await runAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      adapter: createTextAdapter(),
      request: createRequest("Start a run"),
      runId: run.id,
      userMessageId: userMessage.id,
      projectId,
      userId: "test-user-id",
      userMessage: "Start a run",
      aiService,
    });

    expect(classifyStep).not.toHaveBeenCalled();
    const firstEvent = writeSSE.mock.calls[0]?.[0];
    expect(firstEvent).toEqual({
      event: "run_started",
      data: JSON.stringify({ runId: run.id, model: "test-model", preflightMs: null }),
    });
    const eventNames = writeSSE.mock.calls.map(([event]) => event.event);
    expect(eventNames.at(-1)).toBe("done");
    expect(eventNames).not.toContain("error");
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
          adapter: createTextAdapter(),
          request: createRequest("Finish after history is cleared"),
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
    const { aiService } = createMockServices();
    const writeSSE = vi.fn();

    await expect(
      runAgentRuntime({
        stream: { aborted: false, onAbort: vi.fn(), writeSSE },
        adapter: createRunDeletingAdapter(run.id, userMessage.id),
        request: createRequest("Clear history before persistence"),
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
