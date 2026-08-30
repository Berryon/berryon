import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentEvents } from "../../db/schema";
import type { AgentModelSessionRequest } from "../../lib/agent-model/types";
import { createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { startAgentRun } from "./agent-run-persistence";
import type { MastraAgentLanguageModel } from "./mastra-model";
import { runMastraAgentRuntime } from "./mastra-runtime";

describe("Mastra Agent runtime client actions", () => {
  let projectId = "";

  beforeEach(async () => {
    await cleanupDatabase();
    const user = await createTestUser({ id: "agent-v2-user", credits: 1000 });
    projectId = (await createTestProject(user.id)).id;
  });

  it("dispatches every client action emitted in one model iteration", async () => {
    const { aiService } = createMockServices();
    const request: AgentModelSessionRequest = {
      system: [{ text: "Create both requested labels." }],
      initialMessages: [{ role: "user", content: "Create a product label and a packaging label." }],
      tools: [
        {
          name: "create_script",
          description: "Create a canvas label",
          inputSchema: {
            type: "object",
            properties: {
              title: { type: "string" },
              content: { type: "string" },
              position: {
                type: "object",
                properties: { x: { type: "number" }, y: { type: "number" } },
                required: ["x", "y"],
              },
            },
            required: ["title", "content", "position"],
          },
        },
      ],
      maxOutputTokens: 8192,
      disableParallelToolCalls: false,
      requiredToolName: "create_script",
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-user",
      model: "deepseek-v4-flash-vision-exp",
      selectedSkillId: null,
      userMessage: {
        text: "Create a product label and a packaging label.",
        content: [{ type: "text", content: "Create a product label and a packaging label." }],
      },
    });
    const writeSSE = vi.fn(async (_event: { event: string; data: string }) => undefined);
    const model = new MastraLanguageModelV2Mock({
      doStream: {
        stream: streamParts([
          { type: "stream-start", warnings: [] },
          { type: "tool-input-start", id: "call-product", toolName: "create_script" },
          {
            type: "tool-input-delta",
            id: "call-product",
            delta: '{"title":"Product","content":"Product image","position":{"x":100,"y":200}}',
          },
          { type: "tool-input-end", id: "call-product" },
          { type: "tool-input-start", id: "call-packaging", toolName: "create_script" },
          {
            type: "tool-input-delta",
            id: "call-packaging",
            delta: '{"title":"Packaging","content":"Packaging image","position":{"x":500,"y":200}}',
          },
          { type: "tool-input-end", id: "call-packaging" },
          {
            type: "finish",
            finishReason: "tool-calls",
            usage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 },
          },
        ]),
      },
    });

    await runMastraAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      model: model as unknown as MastraAgentLanguageModel,
      identity: {
        provider: "deepseek",
        protocol: "openai-chat-completions",
        model: "deepseek-v4-flash-vision-exp",
      },
      request,
      runId,
      userMessageId,
      projectId,
      userId: "agent-v2-user",
      userMessage: "Create a product label and a packaging label.",
      aiService,
    });

    const actions = writeSSE.mock.calls
      .map(([event]) => event)
      .filter((event) => event.event === "action")
      .map((event) => JSON.parse(event.data));
    expect(actions).toHaveLength(2);
    expect(actions.map((action) => action.toolCallId)).toEqual(["call-product", "call-packaging"]);
    const events = await db
      .select({ type: agentEvents.type, payload: agentEvents.payload })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId));
    expect(
      events.filter(
        (event) =>
          event.type === "tool_status" &&
          (event.payload as { status?: string }).status === "dispatched",
      ),
    ).toHaveLength(2);
  });
});

function streamParts(parts: unknown[]): ReadableStream {
  return new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(part);
      controller.close();
    },
  });
}
