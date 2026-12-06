import "./output-review.test-support";
import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { publicMediaAssets } from "@repo/shared";
import { asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentEvents, agentMessages } from "../../db/schema";
import type { AgentModelSessionRequest } from "../../lib/agent-model/types";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import actionsRoute from "./actions";
import { startAgentRun } from "./agent-run-persistence";
import type { MastraAgentLanguageModel } from "./mastra-model";
import { runMastraAgentRuntime } from "./mastra-runtime";
import { buildAgentTools } from "./tools";

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: { id: "agent-v2-user", name: "Agent V2 User", email: "agent-v2@example.com" },
    session: { id: "agent-v2-session" },
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

describe("Mastra Agent runtime canvas acknowledgement", () => {
  let projectId = "";

  beforeEach(async () => {
    const user = await createTestUser({ id: "agent-v2-user", credits: 1000 });
    projectId = (await createTestProject(user.id)).id;
  });

  it("reads the client-confirmed canvas after applying a layout", async () => {
    const { aiService } = createMockServices();
    const tools = (await buildAgentTools({ includeV2CanvasTools: true })).filter((tool) =>
      ["read_canvas", "arrange_shapes"].includes(tool.name),
    );
    const request: AgentModelSessionRequest = {
      system: [{ text: "Verify layout work after applying it." }],
      initialMessages: [{ role: "user", content: "Move the final shape." }],
      tools,
      maxOutputTokens: 8192,
      disableParallelToolCalls: false,
      requiredToolName: "arrange_shapes",
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-user",
      model: "deepseek-v4-flash-vision-exp",
      selectedSkillId: null,
      userMessage: {
        text: "Move the final shape.",
        content: [{ type: "text", content: "Move the final shape." }],
      },
    });
    let call = 0;
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => ({
        stream: streamParts(
          [
            toolStream("call-read-before", "read_canvas", '{"shapeIds":["final"]}'),
            toolStream(
              "call-arrange",
              "arrange_shapes",
              '{"layout":"free","positions":[{"shapeId":"shape:final","x":20,"y":30}]}',
            ),
            [
              { type: "stream-start", warnings: [] },
              { type: "text-start", id: "verified-text" },
              { type: "text-delta", id: "verified-text", delta: "已整理完成。" },
              { type: "text-end", id: "verified-text" },
              {
                type: "finish",
                finishReason: "stop",
                usage: { inputTokens: 10, outputTokens: 3, totalTokens: 13 },
              },
            ],
          ][call++] ?? [],
        ),
      }),
    });
    Object.defineProperty(model, "supportedUrls", {
      value: { "image/*": [/^https?:\/\/.*$/] },
    });
    const confirmedCanvas = {
      shapes: [
        {
          id: "shape:final",
          type: "image",
          x: 20,
          y: 30,
          w: 100,
          h: 100,
          props: { assetUrl: publicMediaAssets["/background-remover/product-cutout.webp"]!.url },
        },
      ],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 1200, h: 800 },
      assets: [],
      taskSummaries: [],
    };
    const actionsApp = new Hono().route("/actions", actionsRoute);
    const writeSSE = vi.fn(async (event: { event: string; data: string }) => {
      if (event.event !== "action") return;
      const action = JSON.parse(event.data) as { toolCallId: string };
      const response = await actionsApp.request("/actions/ack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          runId,
          projectId,
          toolCallId: action.toolCallId,
          success: true,
          canvasContext: confirmedCanvas,
        }),
      });
      expect(response.status).toBe(200);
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
      userMessage: "Move the final shape.",
      aiService,
      enableCanvasHarness: true,
      waitForCanvasActionAcknowledgements: true,
      canvasShapeIds: ["shape:final"],
      canvasContext: {
        ...confirmedCanvas,
        shapes: [{ ...confirmedCanvas.shapes[0], x: 0, y: 0 }],
      },
    });

    expect(model.doStreamCalls.map((modelCall) => modelCall.toolChoice)).toEqual([
      { type: "tool", toolName: "read_canvas" },
      { type: "tool", toolName: "arrange_shapes" },
      { type: "auto" },
    ]);
    expect(model.doStreamCalls.map((modelCall) => modelCall.providerOptions)).toEqual([
      { openai: { reasoningEffort: "none" } },
      { openai: { reasoningEffort: "none" } },
      { openai: { reasoningEffort: "low" } },
    ]);
    expect(JSON.stringify(model.doStreamCalls[2]?.prompt)).toContain(
      "[arrange_shapes] Canvas action succeeded",
    );
    expect(JSON.stringify(model.doStreamCalls[2]?.prompt)).toContain(
      "Verified post-action canvas state",
    );
    expect(JSON.stringify(model.doStreamCalls[2]?.prompt)).toContain('"x":20');
    const [assistantMessage] = await db
      .select({ content: agentMessages.content })
      .from(agentMessages)
      .where(eq(agentMessages.role, "assistant"));
    expect(assistantMessage.content).toContainEqual({
      type: "text",
      content: "Arranged the specified canvas elements; text and image content are unchanged.",
    });
    const events = await db
      .select({ type: agentEvents.type, payload: agentEvents.payload })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId))
      .orderBy(asc(agentEvents.sequence));
    const arrangeEvents = events.filter(
      (event) => "toolCallId" in event.payload && event.payload.toolCallId === "call-arrange",
    );
    expect(arrangeEvents.filter((event) => event.type === "tool_call")).toHaveLength(1);
    expect(
      arrangeEvents
        .filter((event) => event.type === "tool_status")
        .map((event) => ("status" in event.payload ? event.payload.status : null)),
    ).toEqual(["dispatched", "success"]);
    expect(
      events
        .filter((event) => event.type === "tool_call")
        .map((event) => ("toolCallId" in event.payload ? event.payload.toolCallId : null)),
    ).toEqual(["call-read-before", "call-arrange"]);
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

function toolStream(id: string, toolName: string, delta: string) {
  return [
    { type: "stream-start", warnings: [] },
    { type: "tool-input-start", id, toolName },
    { type: "tool-input-delta", id, delta },
    { type: "tool-input-end", id },
    {
      type: "finish",
      finishReason: "tool-calls",
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
    },
  ];
}
