import { describe, expect, it, vi } from "vitest";
import type { AgentModelSession } from "../../lib/agent-model/types";
import { createMockServices } from "../../test/mocks";
import * as emitAction from "./emit-action";
import {
  buildToolActionSignature,
  buildToolOnlyFallbackMessage,
  streamAndEmitTurn,
} from "./stream-turn";

const identity = { provider: "fake-openai", protocol: "fake-responses", model: "test-model" };

describe("streamAndEmitTurn provider boundary", () => {
  it("executes a canonical tool call without knowing the provider protocol", async () => {
    const writeSSE = vi.fn();
    const result = await streamAndEmitTurn({
      session: createSession({
        finishReason: "tool_calls",
        toolCalls: [
          {
            toolCallId: "call-move",
            name: "move_shape",
            input: { shapeId: "shape:1", x: 10, y: 20 },
          },
        ],
      }),
      identity,
      stream: { aborted: false, writeSSE },
      ctx: createContext(),
      telemetry: { systemPromptChars: 10, messageCount: 1, toolCount: 1 },
      allowedToolNames: new Set(["move_shape"]),
    });

    expect(result.shouldContinue).toBe(false);
    expect(result.toolStatuses).toEqual([
      expect.objectContaining({
        toolCallId: "call-move",
        toolName: "move_shape",
        status: "dispatched",
      }),
    ]);
    expect(result.toolResultTexts).toEqual([
      { toolCallId: "call-move", text: "Dispatched move for shape shape:1 to (10, 20)" },
    ]);
    expect(writeSSE.mock.calls.map(([event]) => event.event)).toContain("action");
  });

  it("uses the current user's language for tool-only fallback text", async () => {
    const result = await streamAndEmitTurn({
      session: createSession(
        {
          finishReason: "tool_calls",
          toolCalls: [
            {
              toolCallId: "call-create",
              name: "create_script",
              input: { title: "清单", content: "入口大屏" },
            },
          ],
        },
        undefined,
        "",
      ),
      identity,
      stream: { aborted: false, writeSSE: vi.fn() },
      ctx: createContext(),
      telemetry: { systemPromptChars: 10, messageCount: 1, toolCount: 1 },
      allowedToolNames: new Set(["create_script"]),
      fallbackLanguageText: "请创建一张落地清单",
    });

    expect(result.messageTexts).toEqual(["我来创建这张文字卡片。"]);
  });

  it("uses completed tense after a verified tool succeeds", () => {
    expect(
      buildToolOnlyFallbackMessage(
        [
          {
            toolUseId: "call-update",
            name: "update_script",
            input: { shapeId: "shape:1", mode: "append", content: "交付检查" },
          },
        ],
        "请追加交付检查",
        true,
      ),
    ).toBe("文字卡片已更新。");
  });

  it("does not execute partial tool calls after abort", async () => {
    const controller = new AbortController();
    const writeSSE = vi.fn();
    const session = createSession(
      {
        finishReason: "tool_calls",
        toolCalls: [
          {
            toolCallId: "call-delete",
            name: "move_shape",
            input: { shapeId: "shape:danger", x: 1, y: 2 },
          },
        ],
      },
      () => controller.abort(),
    );

    await expect(
      streamAndEmitTurn({
        session,
        identity,
        stream: { aborted: false, writeSSE },
        ctx: createContext(),
        telemetry: { systemPromptChars: 10, messageCount: 1, toolCount: 1 },
        allowedToolNames: new Set(["move_shape"]),
        abortSignal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(writeSSE.mock.calls.map(([event]) => event.event)).not.toContain("action");
  });

  it("does not execute a completed tool call when abort happens during text finalization", async () => {
    const controller = new AbortController();
    const writeSSE = vi.fn(async (event: { event: string }) => {
      if (event.event === "text_segment_start") controller.abort();
    });

    await expect(
      streamAndEmitTurn({
        session: createSession(
          {
            finishReason: "tool_calls",
            toolCalls: [
              {
                toolCallId: "call-move-after-final",
                name: "move_shape",
                input: { shapeId: "shape:1", x: 30, y: 40 },
              },
            ],
          },
          undefined,
          "Working without a message envelope.",
        ),
        identity,
        stream: { aborted: false, writeSSE },
        ctx: createContext(),
        telemetry: { systemPromptChars: 10, messageCount: 1, toolCount: 1 },
        allowedToolNames: new Set(["move_shape"]),
        abortSignal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(writeSSE.mock.calls.map(([event]) => event.event)).not.toContain("action");
  });

  it("rejects a registered tool that was not offered to this model session", async () => {
    const writeSSE = vi.fn();
    const result = await streamAndEmitTurn({
      session: createSession({
        finishReason: "tool_calls",
        toolCalls: [
          {
            toolCallId: "call-not-offered",
            name: "move_shape",
            input: { shapeId: "shape:1", x: 10, y: 20 },
          },
        ],
      }),
      identity,
      stream: { aborted: false, writeSSE },
      ctx: createContext(),
      telemetry: { systemPromptChars: 10, messageCount: 1, toolCount: 0 },
      allowedToolNames: new Set(),
    });

    expect(result.toolStatuses).toEqual([
      expect.objectContaining({
        toolCallId: "call-not-offered",
        status: "error",
        error: "Tool not available for this session: move_shape",
      }),
    ]);
    expect(result.toolResultTexts).toEqual([
      {
        toolCallId: "call-not-offered",
        text: "[move_shape] Error: Tool not available for this session: move_shape",
      },
    ]);
    expect(writeSSE.mock.calls.map(([event]) => event.event)).not.toContain("action");
  });

  it("does not dispatch an identical action again in the same user request", async () => {
    const writeSSE = vi.fn();
    const input = { shapeId: "shape:1", x: 10, y: 20 };
    const result = await streamAndEmitTurn({
      session: createSession({
        finishReason: "tool_calls",
        toolCalls: [{ toolCallId: "call-repeat", name: "move_shape", input }],
      }),
      identity,
      stream: { aborted: false, writeSSE },
      ctx: createContext(),
      telemetry: { systemPromptChars: 10, messageCount: 3, toolCount: 1 },
      allowedToolNames: new Set(["move_shape"]),
      priorToolSignatures: new Set([buildToolActionSignature({ name: "move_shape", input })]),
    });

    expect(result.toolStatuses).toEqual([
      expect.objectContaining({ toolCallId: "call-repeat", status: "success", duplicate: true }),
    ]);
    expect(writeSSE.mock.calls.map(([event]) => event.event)).not.toContain("action");
  });

  it("does not narrate or dispatch a second arrangement pass in the same user request", async () => {
    const writeSSE = vi.fn();
    const firstInput = {
      layout: "free",
      positions: [{ shapeId: "shape:1", x: 100, y: 100 }],
    };
    const revisedInput = {
      layout: "free",
      positions: [{ shapeId: "shape:1", x: 200, y: 200 }],
    };
    const result = await streamAndEmitTurn({
      session: createSession(
        {
          finishReason: "tool_calls",
          toolCalls: [
            {
              toolCallId: "call-repeat-arrange",
              name: "arrange_shapes",
              input: revisedInput,
            },
          ],
        },
        undefined,
        "",
      ),
      identity,
      stream: { aborted: false, writeSSE },
      ctx: createContext(),
      telemetry: { systemPromptChars: 10, messageCount: 3, toolCount: 1 },
      allowedToolNames: new Set(["arrange_shapes"]),
      priorToolSignatures: new Set([
        buildToolActionSignature({ name: "arrange_shapes", input: firstInput }),
      ]),
    });

    expect(result.messageTexts).toEqual([]);
    expect(result.toolStatuses).toEqual([
      expect.objectContaining({
        toolCallId: "call-repeat-arrange",
        status: "success",
        duplicate: true,
      }),
    ]);
    expect(writeSSE.mock.calls.map(([event]) => event.event)).not.toContain("message_delta");
    expect(writeSSE.mock.calls.map(([event]) => event.event)).not.toContain("action");
    expect(
      buildToolActionSignature({
        name: "arrange_shapes",
        input: { ...firstInput, positions: [{ shapeId: "shape:2", x: 100, y: 100 }] },
      }),
    ).not.toBe(buildToolActionSignature({ name: "arrange_shapes", input: firstInput }));
  });

  it("records a completed handler and starts no later tool after abort during dispatch", async () => {
    const controller = new AbortController();
    const writeSSE = vi.fn(async (event: { event: string }) => {
      if (event.event === "action") controller.abort();
    });
    const result = await streamAndEmitTurn({
      session: createSession({
        finishReason: "tool_calls",
        toolCalls: [
          {
            toolCallId: "call-first",
            name: "move_shape",
            input: { shapeId: "shape:1", x: 10, y: 20 },
          },
          {
            toolCallId: "call-second",
            name: "move_shape",
            input: { shapeId: "shape:2", x: 30, y: 40 },
          },
        ],
      }),
      identity,
      stream: { aborted: false, writeSSE },
      ctx: createContext(),
      telemetry: { systemPromptChars: 10, messageCount: 1, toolCount: 1 },
      allowedToolNames: new Set(["move_shape"]),
      abortSignal: controller.signal,
    });

    expect(result.abortedAfterDispatch).toBe(true);
    expect(result.toolStatuses).toEqual([
      expect.objectContaining({ toolCallId: "call-first", status: "dispatched" }),
    ]);
    expect(writeSSE.mock.calls.filter(([event]) => event.event === "action")).toHaveLength(1);
  });

  it("does not force a paid generation tool from conversational wording", async () => {
    const writeSSE = vi.fn();
    const result = await streamAndEmitTurn({
      session: createSession(
        { finishReason: "stop", toolCalls: [] },
        undefined,
        "<message>好的，马上出图！</message>",
      ),
      identity,
      stream: { aborted: false, writeSSE },
      ctx: createContext(),
      telemetry: { systemPromptChars: 10, messageCount: 1, toolCount: 2 },
      allowedToolNames: new Set(["generate_image", "generate_video"]),
    });

    expect(result.anomalies).not.toContain("GENERATION_PROMPT_IGNORED");
    expect(result.protocolViolation).toBeNull();
  });
  it("ends a legacy batch once decomposition has been accepted", async () => {
    const handler = vi.spyOn(emitAction, "emitPreparedToolAction").mockResolvedValueOnce({
      toolCallId: "layers",
      toolName: "decompose_image",
      status: "pending",
      taskId: "task",
      generationTask: {
        operation: "decompose",
        taskId: "task",
        mediaType: "image",
        status: "queued",
      },
    });
    try {
      const result = await streamAndEmitTurn({
        session: createSession({
          finishReason: "tool_calls",
          toolCalls: [
            { toolCallId: "layers", name: "decompose_image", input: { mode: "layers" } },
            { toolCallId: "duplicate", name: "decompose_image", input: { mode: "layers" } },
          ],
        }),
        identity,
        stream: { aborted: false, writeSSE: vi.fn() },
        ctx: { ...createContext(), userMessage: "Separate this image into editable layers" },
        telemetry: { systemPromptChars: 10, messageCount: 1, toolCount: 1 },
        allowedToolNames: new Set(["decompose_image"]),
      });
      expect(result.shouldContinue).toBe(false);
      expect(result.toolStatuses).toMatchObject([{ taskId: "task" }]);
      expect(handler).toHaveBeenCalledOnce();
    } finally {
      handler.mockRestore();
    }
  });
  it("returns grid directions and stops a legacy batch before the next paid call", async () => {
    const writeSSE = vi.fn();
    const result = await streamAndEmitTurn({
      session: createSession({
        finishReason: "tool_calls",
        toolCalls: [
          { toolCallId: "wrong", name: "decompose_image", input: { mode: "grid" } },
          { toolCallId: "extra", name: "generate_image", input: { prompt: "grid" } },
        ],
      }),
      identity,
      stream: { aborted: false, writeSSE },
      ctx: { ...createContext(), userMessage: "把这张图切成九宫格" },
      telemetry: { systemPromptChars: 10, messageCount: 1, toolCount: 2 },
      allowedToolNames: new Set(["generate_image", "decompose_image"]),
    });
    expect(result.shouldContinue).toBe(false);
    expect(result.toolStatuses).toMatchObject([
      { toolCallId: "wrong", errorCode: "DECOMPOSITION_MODE_REQUIRED" },
    ]);
    expect(result.messageTexts).toHaveLength(1);
    expect(result.messageTexts[0]).toMatch(/Node Flow|节点画布|工作流/iu);
    expect(writeSSE.mock.calls.filter(([entry]) => entry.event === "message_delta")).toEqual([
      [{ event: "message_delta", data: JSON.stringify({ text: result.messageTexts[0] }) }],
    ]);
  });
  it("returns the actual Bria admission error and prevents an automatic replacement task", async () => {
    const error = "Bria AD Delayer requires the Workflow generation runtime";
    const handler = vi.spyOn(emitAction, "emitPreparedToolAction").mockResolvedValueOnce({
      toolCallId: "layers",
      toolName: "decompose_image",
      status: "error",
      error,
      errorCode: "MODEL_PROVIDER_UNAVAILABLE",
      resultSummary: { submissionFailed: true },
    });
    try {
      const result = await streamAndEmitTurn({
        session: createSession({
          finishReason: "tool_calls",
          toolCalls: [
            { toolCallId: "layers", name: "decompose_image", input: { mode: "editable_text" } },
            { toolCallId: "replacement", name: "generate_image", input: { prompt: "poster" } },
          ],
        }),
        identity,
        stream: { aborted: false, writeSSE: vi.fn() },
        ctx: {
          ...createContext(),
          userMessage: "Split the poster into editable layers using Bria AD Delayer.",
        },
        telemetry: { systemPromptChars: 10, messageCount: 1, toolCount: 2 },
        allowedToolNames: new Set(["decompose_image", "generate_image"]),
      });
      expect(result.shouldContinue).toBe(false);
      expect(result.messageTexts).toEqual([error]);
      expect(handler).toHaveBeenCalledOnce();
    } finally {
      handler.mockRestore();
    }
  });
});

function createSession(
  completion: {
    finishReason: "stop" | "tool_calls" | "max_tokens" | "other";
    toolCalls: Array<{ toolCallId: string; name: string; input: unknown }>;
  },
  beforeFinal?: () => void,
  streamText = "<message>Working.</message>",
): AgentModelSession {
  return {
    streamTurn: () => {
      return {
        final: async () => {
          beforeFinal?.();
          return {
            ...completion,
            usage: null,
            requestHash: "c".repeat(64),
            timing: { firstChunkMs: null, totalMs: 1 },
          };
        },
        [Symbol.asyncIterator]: async function* () {
          yield { type: "text_delta" as const, text: streamText };
        },
      };
    },
  };
}

function createContext() {
  const { aiService } = createMockServices();
  return {
    aiService,
    runId: "run-1",
    userId: "user-1",
    projectId: "project-1",
    toolResultTexts: [],
  };
}
