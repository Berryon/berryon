import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentMessages, agentRuns } from "../../db/schema";
import type { AgentModelSessionRequest } from "../../lib/agent-model/types";
import { createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { startAgentRun } from "./agent-run-persistence";
import type { MastraAgentLanguageModel } from "./mastra-model";
import { runMastraAgentRuntime } from "./mastra-runtime";
import { buildAgentTools } from "./tools";

describe("Mastra Agent guardrail response", () => {
  let projectId = "";

  beforeEach(async () => {
    await cleanupDatabase();
    const user = await createTestUser({ id: "agent-v2-guardrail-user", credits: 1000 });
    projectId = (await createTestProject(user.id)).id;
  });

  it("returns the server response without calling the model", async () => {
    const { aiService } = createMockServices();
    const request: AgentModelSessionRequest = {
      system: [],
      initialMessages: [{ role: "user", content: "Arrange the missing image." }],
      tools: [],
      maxOutputTokens: 8192,
      disableParallelToolCalls: false,
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-guardrail-user",
      model: "deepseek-v4-flash-vision-exp",
      selectedSkillId: null,
      userMessage: {
        text: "Arrange the missing image.",
        content: [{ type: "text", content: "Arrange the missing image." }],
      },
    });
    const model = new MastraLanguageModelV2Mock({
      doStream: { stream: new ReadableStream() },
    });
    const writeSSE = vi.fn(async (_event: { event: string; data: string }) => undefined);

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
      userId: "agent-v2-guardrail-user",
      userMessage: "Arrange the missing image.",
      aiService,
      guardrailResponseText: "The image is unavailable. Regenerate it or continue without it.",
    });

    expect(model.doStreamCalls).toHaveLength(0);
    expect(writeSSE.mock.calls.map(([event]) => event.event)).toContain("message_delta");
    const [assistant] = await db
      .select({ content: agentMessages.content })
      .from(agentMessages)
      .where(eq(agentMessages.role, "assistant"));
    expect(assistant.content).toEqual([
      {
        type: "text",
        content: "The image is unavailable. Regenerate it or continue without it.",
      },
    ]);
  });

  it("recovers once when a read-only turn reaches max tokens without an answer", async () => {
    const { aiService } = createMockServices();
    const tools = (await buildAgentTools({ includeV2CanvasTools: true })).filter(
      (tool) => tool.name === "read_canvas",
    );
    const request: AgentModelSessionRequest = {
      system: [{ text: "Inspect the canvas." }],
      initialMessages: [{ role: "user", content: "先查看画布，然后继续操作。" }],
      tools,
      maxOutputTokens: 8192,
      disableParallelToolCalls: false,
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-guardrail-user",
      model: "MiniMax-M3",
      selectedSkillId: null,
      userMessage: {
        text: "先查看画布，然后继续操作。",
        content: [{ type: "text", content: "先查看画布，然后继续操作。" }],
      },
    });
    const modelResponses = [
      [
        { type: "stream-start", warnings: [] },
        { type: "tool-input-start", id: "call-read", toolName: "read_canvas" },
        { type: "tool-input-delta", id: "call-read", delta: "{}" },
        { type: "tool-input-end", id: "call-read" },
        {
          type: "finish",
          finishReason: "tool-calls",
          usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
        },
      ],
      [
        { type: "stream-start", warnings: [] },
        {
          type: "finish",
          finishReason: "length",
          usage: { inputTokens: 10, outputTokens: 8192, totalTokens: 8202 },
        },
      ],
      [
        { type: "stream-start", warnings: [] },
        { type: "text-start", id: "recovery-text" },
        {
          type: "text-delta",
          id: "recovery-text",
          delta: "当前布局没有需要仅靠移动修复的明显问题，建议保持现状。",
        },
        { type: "text-end", id: "recovery-text" },
        {
          type: "finish",
          finishReason: "stop",
          usage: { inputTokens: 10, outputTokens: 20, totalTokens: 30 },
        },
      ],
    ];
    let call = 0;
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => ({
        stream: streamParts(modelResponses[call++] ?? modelResponses.at(-1)!),
      }),
    });
    const writeSSE = vi.fn(async (_event: { event: string; data: string }) => undefined);

    await runMastraAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      model: model as unknown as MastraAgentLanguageModel,
      identity: {
        provider: "minimax",
        protocol: "anthropic-messages",
        model: "MiniMax-M3",
      },
      request,
      runId,
      userMessageId,
      projectId,
      userId: "agent-v2-guardrail-user",
      userMessage: "先查看画布，然后继续操作。",
      aiService,
      enableCanvasHarness: true,
      canvasContext: {
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1200, h: 800 },
      },
    });

    const [run] = await db
      .select({ status: agentRuns.status })
      .from(agentRuns)
      .where(eq(agentRuns.id, runId));
    expect(model.doStreamCalls).toHaveLength(3);
    expect(run?.status).toBe("completed");
    expect(writeSSE).toHaveBeenCalledWith({
      event: "done",
      data: JSON.stringify({ status: "completed", limitReason: null }),
    });
    expect(writeSSE).toHaveBeenCalledWith({
      event: "message_delta",
      data: JSON.stringify({
        text: "当前布局没有需要仅靠移动修复的明显问题，建议保持现状。",
      }),
    });
    const [assistant] = await db
      .select({ content: agentMessages.content })
      .from(agentMessages)
      .where(eq(agentMessages.role, "assistant"));
    expect(assistant.content).toContainEqual({
      type: "text",
      content: "当前布局没有需要仅靠移动修复的明显问题，建议保持现状。",
    });
    expect(assistant.content).not.toContainEqual({
      type: "text",
      content: "这次没有完成，模型输出达到上限。请重试。",
    });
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
