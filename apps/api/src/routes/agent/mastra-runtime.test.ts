import "./output-review.test-support";
import { InMemoryStore } from "@mastra/core/storage";
import { createMockModel, MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentEvents, agentMessages, agentRuns, agentSteps } from "../../db/schema";
import { env } from "../../env";
import type { AgentModelSessionRequest } from "../../lib/agent-model/types";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { startAgentRun } from "./agent-run-persistence";
import type { MastraAgentLanguageModel } from "./mastra-model";
import { runMastraAgentRuntime } from "./mastra-runtime";
import { hashRequest } from "./mastra-runtime-result";
import { buildAgentTools } from "./tools";

describe("Mastra Agent runtime", () => {
  let projectId = "";

  beforeEach(async () => {
    const user = await createTestUser({ id: "agent-v2-user", balanceMicroUsd: 10_000_000 });
    projectId = (await createTestProject(user.id)).id;
  });

  it.each(
    (["web_search", "web_fetch"] as const).flatMap((researchTool) =>
      (["create_script", "generate_image"] as const).map((nextTool) => ({
        researchTool,
        nextTool,
      })),
    ),
  )(
    "lets $researchTool feed $nextTool and persists its sources",
    async ({ researchTool, nextTool }) => {
      const previousKey = env.DEEPSEEK_API_KEY;
      env.DEEPSEEK_API_KEY = "test-search-key";
      vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
          researchTool === "web_fetch"
            ? Response.json({ title: "Public reference", content: "A public design fact." })
            : Response.json({
                results: [
                  {
                    title: "Public reference",
                    url: "https://example.com/reference",
                    summary: "A public design fact.",
                    snippet: "Public design reference",
                  },
                ],
              }),
        ),
      );
      try {
        const userMessage =
          nextTool === "create_script"
            ? "Search for a public design reference and add a sourced text note to the canvas."
            : "Search for public design references, then generate one square strawberry poster for a cafe. Create an original composition without copying reference images.";
        const nextInput =
          nextTool === "create_script"
            ? {
                title: "Research",
                content:
                  "A public design fact. Source: https://example.com/reference. Reuse rights not verified.",
                position: { x: 0, y: 0 },
              }
            : {
                prompt:
                  "One square strawberry poster for a cafe, original composition with generous whitespace and red fruit on a cream background.",
                artifactIntent: "square strawberry cafe poster",
                aspectRatio: "1:1",
                numberOfImages: 1,
              };
        const { runId, userMessageId } = await startAgentRun({
          projectId,
          userId: "agent-v2-user",
          model: "mock",
          selectedSkillId: null,
          userMessage: { text: userMessage, content: [{ type: "text", content: userMessage }] },
        });
        const researchInput =
          researchTool === "web_fetch"
            ? { url: "https://example.com/reference" }
            : { query: "public design reference" };
        let step = 0;
        const model = new MastraLanguageModelV2Mock({
          doStream: async () => {
            const searching = step++ === 0;
            const toolName = searching ? researchTool : nextTool;
            return {
              stream: streamParts([
                { type: "stream-start", warnings: [] },
                { type: "text-start", id: "text" },
                {
                  type: "text-delta",
                  id: "text",
                  delta: searching
                    ? "I'll search public references."
                    : "Research: [reference](https://example.com/reference). I'll create the requested artifact.",
                },
                { type: "text-end", id: "text" },
                { type: "tool-input-start", id: toolName, toolName },
                {
                  type: "tool-input-delta",
                  id: toolName,
                  delta: JSON.stringify(searching ? researchInput : nextInput),
                },
                { type: "tool-input-end", id: toolName },
                {
                  type: "finish",
                  finishReason: "tool-calls",
                  usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
                },
              ]),
            };
          },
        });
        const writeSSE = vi.fn(async (_event: { event: string; data: string }) => undefined);
        await runMastraAgentRuntime({
          stream: { aborted: false, onAbort: vi.fn(), writeSSE },
          model: model as unknown as MastraAgentLanguageModel,
          identity: { provider: "mock", protocol: "openai-chat-completions", model: "mock" },
          request: {
            system: [
              {
                text: "Research then create the requested artifact, never import reference images.",
              },
            ],
            initialMessages: [{ role: "user", content: userMessage }],
            tools: (await buildAgentTools({ includeWebResearch: true })).filter(
              (tool) => tool.name === researchTool || tool.name === nextTool,
            ),
            maxOutputTokens: 8192,
            disableParallelToolCalls: true,
          },
          runId,
          userMessageId,
          projectId,
          userId: "agent-v2-user",
          userMessage,
          aiService: createMockServices().aiService,
        });
        expect(model.doStreamCalls).toHaveLength(2);
        expect(JSON.stringify(model.doStreamCalls[1].prompt)).toContain("A public design fact.");
        expect(writeSSE.mock.calls.map(([event]) => event.event)).toContain("action");
        if (nextTool === "generate_image") {
          expect(
            writeSSE.mock.calls.some(([event]) => event.data.includes("generation_task_submitted")),
          ).toBe(true);
        }
        const [assistant] = await db
          .select({ content: agentMessages.content })
          .from(agentMessages)
          .where(eq(agentMessages.role, "assistant"));
        expect(assistant.content).toContainEqual(
          expect.objectContaining({
            type: "action",
            action: expect.objectContaining({
              type: researchTool,
              status: "success",
              ...(researchTool === "web_fetch"
                ? {
                    webFetch: {
                      source: { title: "Public reference", url: "https://example.com/reference" },
                      retrievedAt: expect.any(String),
                    },
                  }
                : {
                    webSearch: {
                      sources: [
                        { title: "Public reference", url: "https://example.com/reference" },
                      ],
                      retrievedAt: expect.any(String),
                    },
                  }),
            }),
          }),
        );
      } finally {
        env.DEEPSEEK_API_KEY = previousKey;
        vi.unstubAllGlobals();
      }
    },
  );
  it("normalizes a Mastra-owned plain-text turn through Berryon persistence and SSE", async () => {
    const { aiService } = createMockServices();
    const request: AgentModelSessionRequest = {
      system: [{ text: "Reply inside a message envelope." }],
      initialMessages: [
        { role: "user", content: "Let's discuss directions; don't generate an image." },
      ],
      tools: [
        {
          name: "generate_image",
          description: "Generate an image",
          inputSchema: {
            type: "object",
            properties: { prompt: { type: "string" } },
            required: ["prompt"],
          },
        },
      ],
      maxOutputTokens: 8192,
      disableParallelToolCalls: false,
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-user",
      model: "MiniMax-M3",
      selectedSkillId: null,
      userMessage: {
        text: "Use Agent V2",
        content: [{ type: "text", content: "Use Agent V2" }],
      },
    });
    const writeSSE = vi.fn(async (_event: { event: string; data: string }) => undefined);
    await runMastraAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      model: createMockModel({
        mockText: "Agent V2 works.",
        version: "v2",
      }) as unknown as MastraAgentLanguageModel,
      identity: {
        provider: "minimax",
        protocol: "anthropic-messages",
        model: "MiniMax-M3",
      },
      request,
      runId,
      userMessageId,
      projectId,
      userId: "agent-v2-user",
      userMessage: "Use Agent V2",
      aiService,
    });

    const [run] = await db
      .select({ status: agentRuns.status, model: agentRuns.model })
      .from(agentRuns)
      .where(eq(agentRuns.id, runId));
    const [assistant] = await db
      .select({ content: agentMessages.content })
      .from(agentMessages)
      .where(eq(agentMessages.role, "assistant"));
    const [step] = await db
      .select({ provider: agentSteps.provider, model: agentSteps.model })
      .from(agentSteps)
      .where(eq(agentSteps.runId, runId));

    expect(run).toEqual({ status: "completed", model: "MiniMax-M3" });
    expect(assistant.content).toEqual([{ type: "text", content: "Agent V2 works." }]);
    expect(step).toEqual({ provider: "minimax", model: "MiniMax-M3" });
    expect(writeSSE.mock.calls[0]?.[0]).toMatchObject({
      event: "run_started",
      data: expect.stringContaining('"engine":"mastra"'),
    });
    expect(writeSSE.mock.calls.map(([event]) => event.event)).toContain("done");
    expect(writeSSE.mock.calls.map(([event]) => event.event)).not.toContain("action");
  });

  it("persists an actual native skill call and makes its instructions available to the next model step", async () => {
    const { aiService } = createMockServices();
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-user",
      model: "mock",
      selectedSkillId: null,
      userMessage: {
        text: "Explain the crayon effect",
        content: [{ type: "text", content: "Explain the crayon effect" }],
      },
    });
    let calls = 0;
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => ({
        stream: streamParts(
          calls++ === 0
            ? [
                { type: "stream-start", warnings: [] },
                { type: "tool-input-start", id: "load-skill", toolName: "skill" },
                { type: "tool-input-delta", id: "load-skill", delta: '{"name":"photo-to-crayon"}' },
                { type: "tool-input-end", id: "load-skill" },
                {
                  type: "finish",
                  finishReason: "tool-calls",
                  usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
                },
              ]
            : [
                { type: "stream-start", warnings: [] },
                { type: "text-start", id: "answer" },
                {
                  type: "text-delta",
                  id: "answer",
                  delta: "The effect redraws your source image in crayon.",
                },
                { type: "text-end", id: "answer" },
                {
                  type: "finish",
                  finishReason: "stop",
                  usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
                },
              ],
        ),
      }),
    });
    const writeSSE = vi.fn(async (_event: { event: string; data: string }) => undefined);
    await runMastraAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      model: model as unknown as MastraAgentLanguageModel,
      identity: { provider: "mock", protocol: "openai-chat-completions", model: "mock" },
      request: {
        system: [{ text: "Explain the requested effect without generating." }],
        initialMessages: [{ role: "user", content: "Explain the crayon effect" }],
        tools: [],
        maxOutputTokens: 8192,
        disableParallelToolCalls: true,
      },
      runId,
      userMessageId,
      projectId,
      userId: "agent-v2-user",
      userMessage: "Explain the crayon effect",
      aiService,
    });
    expect(model.doStreamCalls).toHaveLength(2);
    expect(JSON.stringify(model.doStreamCalls[1]?.prompt)).toContain("effectSkillId");
    const events = await db
      .select({ type: agentEvents.type, payload: agentEvents.payload })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId));
    expect(events).toContainEqual({
      type: "tool_call",
      payload: expect.objectContaining({ toolCallId: "load-skill", toolName: "skill" }),
    });
    expect(events).toContainEqual({
      type: "tool_status",
      payload: expect.objectContaining({
        toolCallId: "load-skill",
        status: "success",
        costsCredits: false,
      }),
    });
    const steps = await db
      .select({ response: agentSteps.responseContent })
      .from(agentSteps)
      .where(eq(agentSteps.runId, runId));
    expect(JSON.stringify(steps)).toContain("effectSkillId");
    expect(writeSSE.mock.calls.some(([event]) => event.event === "action")).toBe(false);
  });

  it("executes a required Berryon tool with DeepSeek thinking disabled", async () => {
    const { aiService } = createMockServices();
    const request: AgentModelSessionRequest = {
      system: [{ text: "Use the required tool." }],
      initialMessages: [{ role: "user", content: "Select shape:a" }],
      tools: [
        {
          name: "select_shape",
          description: "Select shapes",
          inputSchema: {
            type: "object",
            properties: { shapeIds: { type: "array", items: { type: "string" } } },
            required: ["shapeIds"],
          },
        },
      ],
      maxOutputTokens: 8192,
      disableParallelToolCalls: false,
      requiredToolName: "select_shape",
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-user",
      model: "deepseek-v4-flash-vision-exp",
      selectedSkillId: null,
      userMessage: {
        text: "Select shape:a",
        content: [{ type: "text", content: "Select shape:a" }],
      },
    });
    const writeSSE = vi.fn(async (_event: { event: string; data: string }) => undefined);
    const model = new MastraLanguageModelV2Mock({
      doStream: {
        stream: streamParts([
          { type: "stream-start", warnings: [] },
          { type: "tool-input-start", id: "call-1", toolName: "select_shape" },
          {
            type: "tool-input-delta",
            id: "call-1",
            delta: '{"shapeIds":["shape:a"]}',
          },
          { type: "tool-input-end", id: "call-1" },
          {
            type: "finish",
            finishReason: "tool-calls",
            usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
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
      userMessage: "Select shape:a",
      aiService,
    });

    const action = writeSSE.mock.calls
      .map(([event]) => event)
      .find((event) => event.event === "action");
    expect(JSON.parse(action?.data ?? "{}")).toMatchObject({
      _type: "select_shape",
      shapeIds: ["shape:a"],
      toolCallId: "call-1",
    });
    const [step] = await db
      .select({ responseContent: agentSteps.responseContent })
      .from(agentSteps)
      .where(eq(agentSteps.runId, runId));
    expect(step.responseContent).toMatchObject({ anomalies: [] });
    expect(model.doStreamCalls[0]?.providerOptions).toEqual({
      openai: { reasoningEffort: "none" },
    });
    const events = await db
      .select({ type: agentEvents.type, payload: agentEvents.payload })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId));
    expect(events).toContainEqual({
      type: "tool_status",
      payload: expect.objectContaining({ toolName: "select_shape", status: "dispatched" }),
    });
    expect(events).toContainEqual({
      type: "text_segment",
      payload: { role: "assistant", text: "I'll select the element." },
    });
  });

  it("observes non-empty canvas shapes before a required V2 layout mutation", async () => {
    const { aiService } = createMockServices();
    const tools = (await buildAgentTools({ includeV2CanvasTools: true })).filter((tool) =>
      ["read_canvas", "arrange_shapes"].includes(tool.name),
    );
    const request: AgentModelSessionRequest = {
      system: [{ text: "Read exact targets before arranging them." }],
      initialMessages: [{ role: "user", content: "Arrange the final image." }],
      tools,
      maxOutputTokens: 8192,
      disableParallelToolCalls: false,
      requiredToolName: "arrange_shapes",
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-user",
      model: "MiniMax-M3",
      selectedSkillId: null,
      userMessage: {
        text: "Arrange the final image.",
        content: [{ type: "text", content: "Arrange the final image." }],
      },
    });
    let call = 0;
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => ({
        stream: streamParts(
          call++ === 0
            ? [
                { type: "stream-start", warnings: [] },
                { type: "text-start", id: "read-text" },
                { type: "text-delta", id: "read-text", delta: "I will inspect the canvas." },
                { type: "text-end", id: "read-text" },
                { type: "tool-input-start", id: "call-read", toolName: "read_canvas" },
                {
                  type: "tool-input-delta",
                  id: "call-read",
                  delta: '{"shapeIds":["final"]}',
                },
                { type: "tool-input-end", id: "call-read" },
                {
                  type: "finish",
                  finishReason: "tool-calls",
                  usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
                },
              ]
            : [
                { type: "stream-start", warnings: [] },
                { type: "text-start", id: "arrange-text" },
                { type: "text-delta", id: "arrange-text", delta: "I will arrange the notes." },
                { type: "text-end", id: "arrange-text" },
                { type: "tool-input-start", id: "call-arrange", toolName: "arrange_shapes" },
                {
                  type: "tool-input-delta",
                  id: "call-arrange",
                  delta: '{"layout":"free","positions":[{"shapeId":"shape:final","x":20,"y":30}]}',
                },
                { type: "tool-input-end", id: "call-arrange" },
                {
                  type: "finish",
                  finishReason: "tool-calls",
                  usage: { inputTokens: 12, outputTokens: 7, totalTokens: 19 },
                },
              ],
        ),
      }),
    });
    Object.defineProperty(model, "supportedUrls", {
      value: { "image/*": [/^https?:\/\/.*$/] },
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
      userId: "agent-v2-user",
      userMessage: "Arrange the final image.",
      aiService,
      enableCanvasHarness: true,
      canvasShapeIds: ["shape:final"],
      canvasContext: {
        shapes: [
          {
            id: "shape:final",
            type: "image",
            x: 0,
            y: 0,
            w: 100,
            h: 100,
            props: { assetUrl: "https://img.berryon.ai/project/final.webp" },
          },
        ],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1200, h: 800 },
      },
    });

    expect(model.doStreamCalls.map((modelCall) => modelCall.toolChoice)).toEqual([
      { type: "tool", toolName: "read_canvas" },
      { type: "tool", toolName: "arrange_shapes" },
    ]);
    expect(JSON.stringify(model.doStreamCalls[0]?.prompt)).not.toContain("final.webp");
    expect(JSON.stringify(model.doStreamCalls[1]?.prompt)).toContain(
      "https://img.berryon.ai/project/final.webp",
    );
    expect(JSON.stringify(model.doStreamCalls[1]?.prompt)).not.toContain("base64");
    const action = writeSSE.mock.calls
      .map(([event]) => event)
      .find((event) => event.event === "action");
    expect(JSON.parse(action?.data ?? "{}")).toMatchObject({
      _type: "arrange_shapes",
      positions: [{ shapeId: "shape:final", x: 20, y: 30 }],
    });
    const [assistantMessage] = await db
      .select({ content: agentMessages.content })
      .from(agentMessages)
      .where(eq(agentMessages.role, "assistant"));
    expect(assistantMessage.content).toEqual([
      { type: "text", content: "I will arrange the notes." },
      {
        type: "action",
        action: expect.objectContaining({ toolCallId: "call-read", status: "success" }),
      },
      {
        type: "action",
        action: expect.objectContaining({ toolCallId: "call-arrange", status: "dispatched" }),
      },
    ]);
  });

  it.each([
    { name: "keeps the required tool forced during successful processor retries", exhaust: false },
    { name: "fails when required-tool processor retries are exhausted", exhaust: true },
  ])("$name", async ({ exhaust }) => {
    const { aiService } = createMockServices();
    const request: AgentModelSessionRequest = {
      system: [{ text: "Use the required tool." }],
      initialMessages: [{ role: "user", content: "Select shape:a" }],
      tools: [
        {
          name: "select_shape",
          description: "Select shapes",
          inputSchema: {
            type: "object",
            properties: { shapeIds: { type: "array", items: { type: "string" } } },
            required: ["shapeIds"],
          },
        },
      ],
      maxOutputTokens: 8192,
      disableParallelToolCalls: false,
      requiredToolName: "select_shape",
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-user",
      model: "MiniMax-M3",
      selectedSkillId: null,
      userMessage: {
        text: "Select shape:a",
        content: [{ type: "text", content: "Select shape:a" }],
      },
    });
    let attempt = 0;
    const invalidFinishes = exhaust
      ? (["stop", "stop", "stop"] as const)
      : (["stop", "tool-calls"] as const);
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => {
        const invalidFinish = invalidFinishes[attempt++];
        if (invalidFinish) return { stream: finishParts(invalidFinish) };
        return {
          stream: streamParts([
            { type: "stream-start", warnings: [] },
            { type: "tool-input-start", id: "call-retry", toolName: "select_shape" },
            {
              type: "tool-input-delta",
              id: "call-retry",
              delta: '{"shapeIds":["shape:a"]}',
            },
            { type: "tool-input-end", id: "call-retry" },
            {
              type: "finish",
              finishReason: "tool-calls",
              usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
            },
          ]),
        };
      },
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
      userId: "agent-v2-user",
      userMessage: "Select shape:a",
      aiService,
    });

    expect(model.doStreamCalls).toHaveLength(3);
    expect(model.doStreamCalls.map((call) => call.toolChoice)).toEqual(
      Array(3).fill({ type: "tool", toolName: "select_shape" }),
    );
    const prompts = model.doStreamCalls.map((call) => JSON.stringify(call.prompt));
    expect(prompts[0]).not.toContain("provider ignored the required tool choice");
    expect(prompts[1]).toContain("provider ignored the required tool choice");
    expect(prompts.join("\n")).not.toContain(
      "Execute the current user request with the single provided native tool",
    );
    const [run] = await db
      .select({ status: agentRuns.status })
      .from(agentRuns)
      .where(eq(agentRuns.id, runId));
    const events = writeSSE.mock.calls.map(([event]) => event);
    if (exhaust) {
      expect(run.status).toBe("failed");
      expect(events.map((event) => event.event)).not.toContain("done");
      expect(events.map((event) => event.event)).not.toContain("action");
      expect(events.find((event) => event.event === "error")).toMatchObject({
        data: expect.stringContaining('"code":"AGENT_PROTOCOL_VIOLATION"'),
      });
      const errors = await db
        .select({ payload: agentEvents.payload })
        .from(agentEvents)
        .where(eq(agentEvents.runId, runId));
      expect(errors).toContainEqual({
        payload: expect.objectContaining({
          message: "Agent V2 protocol violation: processor correction budget exhausted",
          code: "AGENT_PROTOCOL_VIOLATION",
          retryable: true,
        }),
      });
      return;
    }
    expect(prompts[2]).toContain("contained no valid tool call");
    expect(run.status).toBe("completed");
    expect(events.map((event) => event.event)).toContain("done");
    expect(events.map((event) => event.event)).not.toContain("error");
    expect(events.filter((event) => event.event === "action")).toHaveLength(1);
    expect(JSON.parse(events.find((event) => event.event === "action")?.data ?? "{}")).toEqual(
      expect.objectContaining({ _type: "select_shape", shapeIds: ["shape:a"] }),
    );
    const steps = await db
      .select({ responseContent: agentSteps.responseContent })
      .from(agentSteps)
      .where(eq(agentSteps.runId, runId))
      .orderBy(asc(agentSteps.turnIndex));
    expect(steps.map((step) => step.responseContent)).toMatchObject([
      {
        anomalies: ["PROCESSOR_RETRY"],
        providerFinishReason: "retry",
        processorCorrections: ["REQUIRED_TOOL_MISSING"],
        timing: { firstChunkMs: null },
      },
      {
        anomalies: ["PROCESSOR_RETRY"],
        providerFinishReason: "retry",
        processorCorrections: ["TOOL_USE_STOP_BUT_NO_TOOLS"],
        timing: { firstChunkMs: null },
      },
      {
        anomalies: [],
        processorCorrections: ["REQUIRED_TOOL_MISSING", "TOOL_USE_STOP_BUT_NO_TOOLS"],
        timing: { firstChunkMs: expect.any(Number) },
      },
    ]);
  });

  it("does not stream textual tool markup after processor retries are exhausted", async () => {
    const { aiService } = createMockServices();
    const request: AgentModelSessionRequest = {
      system: [{ text: "Reply inside a message envelope." }],
      initialMessages: [{ role: "user", content: "Reply safely" }],
      tools: [],
      maxOutputTokens: 8192,
      disableParallelToolCalls: false,
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-user",
      model: "MiniMax-M3",
      selectedSkillId: null,
      userMessage: {
        text: "Reply safely",
        content: [{ type: "text", content: "Reply safely" }],
      },
    });
    const writeSSE = vi.fn(async (_event: { event: string; data: string }) => undefined);

    await runMastraAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      model: createMockModel({
        mockText:
          '<message>I did it.</message><function_calls><invoke name="create_script"></invoke>',
        version: "v2",
      }) as unknown as MastraAgentLanguageModel,
      identity: {
        provider: "minimax",
        protocol: "anthropic-messages",
        model: "MiniMax-M3",
      },
      request,
      runId,
      userMessageId,
      projectId,
      userId: "agent-v2-user",
      userMessage: "Reply safely",
      aiService,
    });

    expect(writeSSE.mock.calls.map(([event]) => event.event)).toContain("error");
    expect(writeSSE.mock.calls.map(([event]) => event.event)).not.toContain("message_delta");
    const errorEvent = writeSSE.mock.calls
      .map(([event]) => event)
      .find((event) => event.event === "error");
    expect(errorEvent?.data).not.toContain("protocol violation");
    expect(errorEvent?.data).not.toContain("NATIVE_TOOL_MARKUP");
  });

  it("records per-step timing breakdown including firstChunkMs, modelMs, toolMs, and clearanceWaitMs", async () => {
    const { aiService } = createMockServices();
    const userMessage = "Generate a clean square poster.";
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-user",
      model: "MiniMax-M3",
      selectedSkillId: null,
      userMessage: {
        text: userMessage,
        content: [{ type: "text", content: userMessage }],
      },
    });
    const tools = (await buildAgentTools()).filter((tool) => tool.name === "generate_image");
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => ({
        stream: streamParts([
          { type: "stream-start", warnings: [] },
          { type: "tool-input-start", id: "gen-1", toolName: "generate_image" },
          {
            type: "tool-input-delta",
            id: "gen-1",
            delta: JSON.stringify({
              prompt: "Minimal square geometric poster on cream paper",
              artifactIntent: "square geometric poster",
              aspectRatio: "1:1",
              numberOfImages: 1,
            }),
          },
          { type: "tool-input-end", id: "gen-1" },
          {
            type: "finish",
            finishReason: "tool-calls",
            usage: { inputTokens: 25, outputTokens: 12, totalTokens: 37 },
          },
        ]),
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
      request: {
        system: [{ text: "Generate the poster." }],
        initialMessages: [{ role: "user", content: userMessage }],
        tools,
        maxOutputTokens: 4096,
        disableParallelToolCalls: true,
      },
      runId,
      userMessageId,
      projectId,
      userId: "agent-v2-user",
      userMessage,
      aiService,
      ensureGenerationClearance: async () => {
        await new Promise((resolve) => setTimeout(resolve, 12));
        return true;
      },
    });

    const [step] = await db
      .select({ responseContent: agentSteps.responseContent })
      .from(agentSteps)
      .where(eq(agentSteps.runId, runId));
    const timing = (
      step?.responseContent as {
        timing?: {
          firstChunkMs: number | null;
          totalMs: number;
          modelMs?: number;
          toolMs?: number;
          clearanceWaitMs?: number;
        };
      }
    )?.timing;
    expect(timing).toBeDefined();
    expect(timing?.firstChunkMs).toEqual(expect.any(Number));
    expect(timing?.firstChunkMs).toBeGreaterThanOrEqual(0);
    expect(timing?.toolMs).toBeGreaterThanOrEqual(10);
    expect(timing?.clearanceWaitMs).toBeGreaterThanOrEqual(10);
    expect(timing?.modelMs).toBeGreaterThanOrEqual(0);
    expect(timing!.modelMs! + timing!.toolMs!).toBeCloseTo(timing!.totalMs, 3);
  });

  it("keeps 0 agent_steps when suspending directly on step 0, and backfills usage and requestHash for pre-suspend completed steps", async () => {
    const { aiService } = createMockServices();
    const request: AgentModelSessionRequest = {
      system: [{ text: "Ask a clarifying question." }],
      initialMessages: [{ role: "user", content: "Design a poster" }],
      tools: [],
      maxOutputTokens: 4096,
      disableParallelToolCalls: true,
    };

    // Case 1: direct suspension on step 0 must leave 0 rows in agent_steps.
    const directRun = await startAgentRun({
      projectId,
      userId: "agent-v2-user",
      model: "MiniMax-M3",
      selectedSkillId: null,
      userMessage: { text: "Direct ask", content: [{ type: "text", content: "Direct ask" }] },
    });
    await runMastraAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE: vi.fn(async () => undefined) },
      model: new MastraLanguageModelV2Mock({
        doStream: async () => ({
          stream: streamParts([
            { type: "stream-start", warnings: [] },
            { type: "tool-input-start", id: "ask-direct", toolName: "ask_user" },
            {
              type: "tool-input-delta",
              id: "ask-direct",
              delta: JSON.stringify({ kind: "text", prompt: "Which style?" }),
            },
            { type: "tool-input-end", id: "ask-direct" },
            {
              type: "finish",
              finishReason: "tool-calls",
              usage: { inputTokens: 15, outputTokens: 8, totalTokens: 23 },
            },
          ]),
        }),
      }) as unknown as MastraAgentLanguageModel,
      identity: { provider: "minimax", protocol: "anthropic-messages", model: "MiniMax-M3" },
      request,
      runId: directRun.runId,
      userMessageId: directRun.userMessageId,
      projectId,
      userId: "agent-v2-user",
      userMessage: "Direct ask",
      aiService,
      questions: {
        storage: new InMemoryStore(),
        onSuspend: vi.fn(async () => undefined),
      },
    });
    expect(
      await db.select().from(agentSteps).where(eq(agentSteps.runId, directRun.runId)),
    ).toHaveLength(0);

    // Case 2: retry on step 0 then suspend on iteration 1 persists 1 row (turnIndex=0) and backfills telemetry.
    const retryRun = await startAgentRun({
      projectId,
      userId: "agent-v2-user",
      model: "MiniMax-M3",
      selectedSkillId: null,
      userMessage: {
        text: "Retry then ask",
        content: [{ type: "text", content: "Retry then ask" }],
      },
    });
    let attempt = 0;
    const expectedRequestBody = { model: "MiniMax-M3", step: 0 };
    await runMastraAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE: vi.fn(async () => undefined) },
      model: new MastraLanguageModelV2Mock({
        doStream: async () => {
          const isRetrySource = attempt++ === 0;
          return {
            ...(isRetrySource ? { request: { body: expectedRequestBody } } : {}),
            stream: streamParts(
              isRetrySource
                ? [
                    { type: "stream-start", warnings: [] },
                    { type: "tool-input-start", id: "ask-bad", toolName: "ask_user" },
                    {
                      type: "tool-input-delta",
                      id: "ask-bad",
                      delta: JSON.stringify({ kind: "single", options: ["A", "B"] }),
                    },
                    { type: "tool-input-end", id: "ask-bad" },
                    {
                      type: "finish",
                      finishReason: "tool-calls",
                      usage: { inputTokens: 44, outputTokens: 19, totalTokens: 63 },
                    },
                  ]
                : [
                    { type: "stream-start", warnings: [] },
                    { type: "tool-input-start", id: "ask-ok", toolName: "ask_user" },
                    {
                      type: "tool-input-delta",
                      id: "ask-ok",
                      delta: JSON.stringify({ kind: "text", prompt: "Which style?" }),
                    },
                    { type: "tool-input-end", id: "ask-ok" },
                    {
                      type: "finish",
                      finishReason: "tool-calls",
                      usage: { inputTokens: 52, outputTokens: 11, totalTokens: 63 },
                    },
                  ],
            ),
          };
        },
      }) as unknown as MastraAgentLanguageModel,
      identity: { provider: "minimax", protocol: "anthropic-messages", model: "MiniMax-M3" },
      request,
      runId: retryRun.runId,
      userMessageId: retryRun.userMessageId,
      projectId,
      userId: "agent-v2-user",
      userMessage: "Retry then ask",
      aiService,
      contextBudget: {
        estimatedInputTokens: 200,
        contextChars: 400,
        maxContextChars: 12000,
        shapeCount: 0,
        selectedShapeCount: 0,
        taskSummaryCount: 0,
        recentStepCount: 0,
        truncated: false,
        preflightMs: 17,
      },
      questions: {
        storage: new InMemoryStore(),
        onSuspend: vi.fn(async () => undefined),
      },
    });
    const backfilledSteps = await db
      .select()
      .from(agentSteps)
      .where(eq(agentSteps.runId, retryRun.runId))
      .orderBy(asc(agentSteps.turnIndex));
    expect(backfilledSteps).toHaveLength(1);
    expect(backfilledSteps[0]).toMatchObject({
      turnIndex: 0,
      usage: {
        inputTokens: 44,
        outputTokens: 19,
        estimatedContextTokens: 200,
        preflightMs: 17,
      },
      responseContent: {
        anomalies: ["PROCESSOR_RETRY"],
        providerFinishReason: "retry",
        processorCorrections: ["ASK_USER_BATCH_INVALID"],
        timing: {
          firstChunkMs: expect.any(Number),
        },
      },
    });
    expect(backfilledSteps[0]?.requestHash).toBe(hashRequest(expectedRequestBody));
  });

  it("defers non-core tools and style skills until search_tools unlocks them", async () => {
    const { aiService } = createMockServices();
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "agent-v2-user",
      model: "mock",
      selectedSkillId: null,
      userMessage: {
        text: "在画布上创建一个笔记",
        content: [{ type: "text", content: "在画布上创建一个笔记" }],
      },
    });
    let step = 0;
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => ({
        stream: streamParts(
          step++ === 0
            ? [
                { type: "stream-start", warnings: [] },
                { type: "text-start", id: "t0" },
                { type: "text-delta", id: "t0", delta: "我先启用脚本笔记工具。" },
                { type: "text-end", id: "t0" },
                { type: "tool-input-start", id: "find-script", toolName: "search_tools" },
                {
                  type: "tool-input-delta",
                  id: "find-script",
                  delta: JSON.stringify({ query: "笔记 script" }),
                },
                { type: "tool-input-end", id: "find-script" },
                {
                  type: "finish",
                  finishReason: "tool-calls",
                  usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
                },
              ]
            : [
                { type: "stream-start", warnings: [] },
                { type: "text-start", id: "t1" },
                { type: "text-delta", id: "t1", delta: "我来在画布上创建笔记。" },
                { type: "text-end", id: "t1" },
                { type: "tool-input-start", id: "note-1", toolName: "create_script" },
                {
                  type: "tool-input-delta",
                  id: "note-1",
                  delta: JSON.stringify({
                    title: "Brief",
                    content: "Unlocked note",
                    position: { x: 0, y: 0 },
                  }),
                },
                { type: "tool-input-end", id: "note-1" },
                {
                  type: "finish",
                  finishReason: "tool-calls",
                  usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
                },
              ],
        ),
      }),
    });
    await runMastraAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE: vi.fn(async () => undefined) },
      model: model as unknown as MastraAgentLanguageModel,
      identity: { provider: "mock", protocol: "openai-chat-completions", model: "mock" },
      request: {
        system: [{ text: "Help the user with canvas tools." }],
        initialMessages: [{ role: "user", content: "在画布上创建一个笔记" }],
        tools: await buildAgentTools({ includeV2CanvasTools: true, includeWebResearch: true }),
        maxOutputTokens: 8192,
        disableParallelToolCalls: true,
      },
      runId,
      userMessageId,
      projectId,
      userId: "agent-v2-user",
      userMessage: "在画布上创建一个笔记",
      aiService,
    });

    expect(model.doStreamCalls).toHaveLength(2);
    const step0ToolNames = (model.doStreamCalls[0]?.tools ?? []).map((tool) => tool.name);
    expect(step0ToolNames).toEqual(
      expect.arrayContaining([
        "generate_image",
        "inspect_image",
        "read_canvas",
        "web_search",
        "search_tools",
        "skill",
        "skill_search",
        "skill_read",
      ]),
    );
    for (const deferred of [
      "generate_video",
      "decompose_image",
      "arrange_shapes",
      "create_script",
      "fs_read",
    ]) {
      expect(step0ToolNames).not.toContain(deferred);
    }
    expect(JSON.stringify(model.doStreamCalls[0]?.prompt)).not.toContain(
      "<name>photo-to-crayon</name>",
    );

    const step1ToolNames = (model.doStreamCalls[1]?.tools ?? []).map((tool) => tool.name);
    expect(step1ToolNames).toEqual(expect.arrayContaining(["create_script", "update_script"]));
    expect(JSON.stringify(model.doStreamCalls[1]?.prompt)).toContain("Canvas Scripts & Notes");
    const events = await db
      .select({ type: agentEvents.type, payload: agentEvents.payload })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId));
    expect(events).toContainEqual({
      type: "tool_status",
      payload: expect.objectContaining({
        toolCallId: "note-1",
        toolName: "create_script",
        status: "dispatched",
      }),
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

function finishParts(finishReason: "stop" | "tool-calls") {
  return streamParts([
    { type: "stream-start", warnings: [] },
    {
      type: "finish",
      finishReason,
      usage: { inputTokens: 10, outputTokens: 1, totalTokens: 11 },
    },
  ]);
}
