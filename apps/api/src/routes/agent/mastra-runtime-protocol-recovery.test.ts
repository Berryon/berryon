import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentEvents, agentMessages, agentRuns, agentSteps } from "../../db/schema";
import type { AgentModelSessionRequest } from "../../lib/agent-model/types";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { startAgentRun } from "./agent-run-persistence";
import type { MastraAgentLanguageModel } from "./mastra-model";
import { runMastraAgentRuntime } from "./mastra-runtime";
import { acceptOutput } from "./output-review.test-helpers";
import { classifyStep } from "./output-review.test-support";
import { getProductSkillDefinition } from "./skill-registry";
import { buildProductSkillSystemBlock, routeProductSkill } from "./skill-runtime";
import { buildAgentTools } from "./tools";

describe("Mastra protocol recovery", () => {
  let projectId = "";

  beforeEach(async () => {
    const user = await createTestUser({
      id: "agent-v2-protocol-user",
      balanceMicroUsd: 10_000_000,
    });
    projectId = (await createTestProject(user.id)).id;
  });

  it("corrects an empty OpenAI-style tool finish without executing a tool", async () => {
    const { aiService } = createMockServices();
    const request: AgentModelSessionRequest = {
      system: [{ text: "Answer safely." }],
      initialMessages: [{ role: "user", content: "Describe the canvas." }],
      tools: [],
      maxOutputTokens: 8192,
      disableParallelToolCalls: false,
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-protocol-user",
      model: "deepseek-v4-flash-vision-exp",
      selectedSkillId: null,
      userMessage: {
        text: "Describe the canvas.",
        content: [{ type: "text", content: "Describe the canvas." }],
      },
    });
    let attempt = 0;
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => ({
        stream: streamParts(
          attempt++ === 0
            ? [
                { type: "stream-start", warnings: [] },
                {
                  type: "finish",
                  finishReason: "tool-calls",
                  usage: { inputTokens: 10, outputTokens: 1, totalTokens: 11 },
                },
              ]
            : [
                { type: "stream-start", warnings: [] },
                { type: "text-start", id: "recovered-text" },
                { type: "text-delta", id: "recovered-text", delta: "Recovered safely." },
                { type: "text-end", id: "recovered-text" },
                {
                  type: "finish",
                  finishReason: "stop",
                  usage: { inputTokens: 12, outputTokens: 3, totalTokens: 15 },
                },
              ],
        ),
      }),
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
      userId: "agent-v2-protocol-user",
      userMessage: "Describe the canvas.",
      aiService,
    });

    expect(model.doStreamCalls).toHaveLength(2);
    expect(writeSSE.mock.calls.map(([event]) => event.event)).not.toContain("action");
    const steps = await db
      .select({ responseContent: agentSteps.responseContent })
      .from(agentSteps)
      .where(eq(agentSteps.runId, runId))
      .orderBy(asc(agentSteps.turnIndex));
    expect(steps).toHaveLength(2);
    expect(steps[0]?.responseContent).toMatchObject({
      anomalies: ["PROCESSOR_RETRY"],
      providerFinishReason: "retry",
      processorCorrections: ["TOOL_USE_STOP_BUT_NO_TOOLS"],
      timing: {
        firstChunkMs: null,
      },
    });
    expect(steps[1]?.responseContent).toMatchObject({
      rawText: "Recovered safely.",
      anomalies: [],
      processorCorrections: ["TOOL_USE_STOP_BUT_NO_TOOLS"],
      timing: {
        firstChunkMs: expect.any(Number),
      },
    });
  });

  it("retries a completed model turn with no visible text or tool", async () => {
    const { aiService } = createMockServices();
    const request: AgentModelSessionRequest = {
      selectedSkill: getProductSkillDefinition("photo-to-crayon"),
      system: [
        buildProductSkillSystemBlock(
          routeProductSkill({ message: "Explain this effect", selectedSkillId: "photo-to-crayon" }),
        )!,
      ],
      initialMessages: [{ role: "user", content: "Give me one useful sentence." }],
      tools: [],
      maxOutputTokens: 8192,
      disableParallelToolCalls: false,
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-protocol-user",
      model: "deepseek-v4-flash-vision-exp",
      selectedSkillId: null,
      userMessage: {
        text: "Give me one useful sentence.",
        content: [{ type: "text", content: "Give me one useful sentence." }],
      },
    });
    let attempt = 0;
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => ({
        stream: streamParts(
          attempt++ === 0
            ? [
                { type: "stream-start", warnings: [] },
                {
                  type: "finish",
                  finishReason: "stop",
                  usage: { inputTokens: 10, outputTokens: 2, totalTokens: 12 },
                },
              ]
            : [
                { type: "stream-start", warnings: [] },
                { type: "text-start", id: "recovered-text" },
                { type: "text-delta", id: "recovered-text", delta: "Recovered visible answer." },
                { type: "text-end", id: "recovered-text" },
                {
                  type: "finish",
                  finishReason: "stop",
                  usage: { inputTokens: 12, outputTokens: 3, totalTokens: 15 },
                },
              ],
        ),
      }),
    });
    const writeSSE = vi.fn(async (_event: { event: string; data: string }) => undefined);

    await runMastraAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      model: model as unknown as MastraAgentLanguageModel,
      identity: {
        provider: "deepseek",
        protocol: "openai-responses",
        model: "deepseek-v4-flash-vision-exp",
      },
      request,
      runId,
      userMessageId,
      projectId,
      userId: "agent-v2-protocol-user",
      userMessage: "Give me one useful sentence.",
      aiService,
    });

    expect(model.doStreamCalls).toHaveLength(2);
    for (const call of model.doStreamCalls)
      expect(JSON.stringify(call.prompt)).toContain("effectSkillId");
    expect(
      writeSSE.mock.calls.some(
        ([event]) =>
          event.event === "message_delta" && event.data.includes("Recovered visible answer."),
      ),
    ).toBe(true);
  });

  it("fails instead of completing when a required tool keeps violating a committed constraint", async () => {
    classifyStep.mockImplementation(async (input) => {
      const verdict = await acceptOutput(input);
      for (const document of verdict.documents) document.issue = "COMMITTED_CONSTRAINT_CONFLICT";
      return verdict;
    });
    const { aiService } = createMockServices();
    const tools = (await buildAgentTools({ includeV2CanvasTools: true })).filter(
      (tool) => tool.name === "update_script",
    );
    const userMessage = "替换这张品牌说明的正文，但保留当前规则。";
    const request: AgentModelSessionRequest = {
      system: [{ text: "Use the required tool." }],
      initialMessages: [{ role: "user", content: userMessage }],
      tools,
      maxOutputTokens: 8192,
      disableParallelToolCalls: false,
      requiredToolName: "update_script",
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-protocol-user",
      model: "deepseek-v4-flash-vision-exp",
      selectedSkillId: null,
      userMessage: {
        text: userMessage,
        content: [{ type: "text", content: userMessage }],
      },
    });
    const writeSSE = vi.fn(async (_event: { event: string; data: string }) => undefined);
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => ({
        stream: streamParts([
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "replace-text" },
          { type: "text-delta", id: "replace-text", delta: "我来更新这张文字卡片。" },
          { type: "text-end", id: "replace-text" },
          { type: "tool-input-start", id: "call-rejected", toolName: "update_script" },
          {
            type: "tool-input-delta",
            id: "call-rejected",
            delta:
              '{"shapeId":"shape:definition","mode":"replace","content":"新的品牌说明正文，采用牛皮纸与手写体。"}',
          },
          { type: "tool-input-end", id: "call-rejected" },
          {
            type: "finish",
            finishReason: "tool-calls",
            usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
          },
        ]),
      }),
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
      userId: "agent-v2-protocol-user",
      userMessage,
      trustedUserText: userMessage,
      aiService,
      canvasShapeIds: ["shape:definition"],
      canvasContext: {
        shapes: [
          {
            id: "shape:definition",
            type: "script",
            x: 0,
            y: 0,
            w: 400,
            h: 600,
            props: {
              committedConstraints: {
                preserve: ["活力橙", "几何无衬线"],
                avoid: ["牛皮纸", "手写体"],
              },
            },
          },
        ],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1000, h: 800 },
      },
    });

    const [run] = await db
      .select({ status: agentRuns.status })
      .from(agentRuns)
      .where(eq(agentRuns.id, runId));
    const [assistant] = await db
      .select({ content: agentMessages.content })
      .from(agentMessages)
      .where(eq(agentMessages.role, "assistant"));
    const events = await db
      .select({ type: agentEvents.type, payload: agentEvents.payload })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId));

    expect(model.doStreamCalls).toHaveLength(3);
    expect(run.status).toBe("failed");
    expect(assistant.content).toEqual([
      {
        type: "error",
        message: "这次没有完成，请重试。",
        code: "AGENT_PROTOCOL_VIOLATION",
        retryable: true,
      },
    ]);
    expect(events).toContainEqual({
      type: "error",
      payload: {
        code: "AGENT_PROTOCOL_VIOLATION",
        message: "Agent V2 protocol violation: processor correction budget exhausted",
        retryable: true,
      },
    });
    expect(writeSSE.mock.calls.map(([event]) => event.event)).toContain("error");
    expect(writeSSE.mock.calls.map(([event]) => event.event)).not.toContain("done");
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
