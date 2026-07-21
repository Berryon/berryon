import type Anthropic from "@anthropic-ai/sdk";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentEvents, agentMessages, agentRuns } from "../../db/schema";
import { createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { runAgentRuntime } from "./agent-runtime";

function createTextResponseStream() {
  return {
    abort: vi.fn(),
    finalMessage: vi.fn().mockResolvedValue({
      id: "msg-finalization",
      type: "message",
      role: "assistant",
      model: "claude-sonnet-4-6",
      content: [{ type: "text", text: "<message>Finalized.</message>" }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 4, output_tokens: 5 },
      container: null,
    }),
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
});
