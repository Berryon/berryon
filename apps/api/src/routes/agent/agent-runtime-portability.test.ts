import "./output-review.test-support";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentEvents, agentRuns, agentSteps } from "../../db/schema";
import type {
  AgentModelAdapter,
  AgentModelCompletion,
  AgentModelSessionRequest,
  AgentModelToolResult,
} from "../../lib/agent-model/types";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { startAgentRun } from "./agent-run-persistence";
import { runAgentRuntime } from "./agent-runtime";

describe("agent runtime model portability", () => {
  let projectId = "";

  beforeEach(async () => {
    const user = await createTestUser({ id: "test-user-id", balanceMicroUsd: 10_000_000 });
    projectId = (await createTestProject(user.id)).id;
  });

  it("completes a rejected-tool continuation through a non-Anthropic session", async () => {
    const turnInputs: Array<{ toolResults?: AgentModelToolResult[] }> = [];
    const adapter = createPortableAdapter(turnInputs);
    const request: AgentModelSessionRequest = {
      system: [{ text: "Portable system" }],
      initialMessages: [{ role: "user", content: "Try the move, then report back" }],
      tools: [
        {
          name: "move_shape",
          description: "Move a shape",
          inputSchema: { type: "object" },
        },
      ],
      maxOutputTokens: 8192,
      disableParallelToolCalls: false,
      requiredToolName: "move_shape",
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "test-user-id",
      model: adapter.identity.model,
      selectedSkillId: null,
      userMessage: {
        text: "Try the move, then report back",
        content: [{ type: "text", content: "Try the move, then report back" }],
      },
    });
    const writeSSE = vi.fn();
    const { aiService } = createMockServices();

    await runAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      adapter,
      request,
      runId,
      userMessageId,
      projectId,
      userId: "test-user-id",
      userMessage: "Try the move, then report back",
      aiService,
    });

    expect(turnInputs).toEqual([
      {},
      {
        toolResults: [
          {
            toolCallId: "portable-call-1",
            content: expect.stringContaining("Retry the same tool with schema-valid values"),
            isError: true,
          },
        ],
      },
    ]);
    const steps = await db
      .select({
        provider: agentSteps.provider,
        stopReason: agentSteps.stopReason,
        usage: agentSteps.usage,
      })
      .from(agentSteps)
      .where(eq(agentSteps.runId, runId))
      .orderBy(agentSteps.turnIndex);
    expect(steps).toEqual([
      {
        provider: "fake-openai",
        stopReason: "tool_calls",
        usage: { inputTokens: 10, outputTokens: 5 },
      },
      { provider: "fake-openai", stopReason: "stop", usage: { inputTokens: 10 } },
    ]);
    const [run] = await db
      .select({ status: agentRuns.status })
      .from(agentRuns)
      .where(eq(agentRuns.id, runId));
    expect(run.status).toBe("completed");
    expect(writeSSE.mock.calls.map(([event]) => event.event)).toContain("done");
  });

  it("cancels after a dispatched tool, persists its trace, and starts no later tool", async () => {
    const adapter = createAbortDuringDispatchAdapter();
    const request: AgentModelSessionRequest = {
      system: [],
      initialMessages: [{ role: "user", content: "Move both shapes" }],
      tools: [
        {
          name: "move_shape",
          description: "Move a shape",
          inputSchema: { type: "object" },
        },
      ],
      maxOutputTokens: 8192,
      disableParallelToolCalls: true,
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "test-user-id",
      model: adapter.identity.model,
      selectedSkillId: null,
      userMessage: {
        text: "Move both shapes",
        content: [{ type: "text", content: "Move both shapes" }],
      },
    });
    let abortListener = () => {};
    const stream = {
      aborted: false,
      onAbort: vi.fn((listener: () => void) => {
        abortListener = listener;
      }),
      writeSSE: vi.fn(async (event: { event: string }) => {
        if (event.event === "action") abortListener();
      }),
    };
    const { aiService } = createMockServices();

    await runAgentRuntime({
      stream,
      adapter,
      request,
      runId,
      userMessageId,
      projectId,
      userId: "test-user-id",
      userMessage: "Move both shapes",
      aiService,
    });

    const [run] = await db
      .select({ status: agentRuns.status })
      .from(agentRuns)
      .where(eq(agentRuns.id, runId));
    const [step] = await db
      .select({ responseContent: agentSteps.responseContent })
      .from(agentSteps)
      .where(eq(agentSteps.runId, runId));
    const events = await db
      .select({ type: agentEvents.type, payload: agentEvents.payload })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId));

    expect(run.status).toBe("cancelled");
    expect(step.responseContent).toMatchObject({
      abortedAfterDispatch: true,
      toolUseBlocks: [expect.objectContaining({ toolUseId: "portable-call-first" })],
    });
    expect(
      events.filter((event) => event.type === "tool_call").map((event) => event.payload),
    ).toEqual([expect.objectContaining({ toolCallId: "portable-call-first" })]);
    expect(stream.writeSSE.mock.calls.filter(([event]) => event.event === "action")).toHaveLength(
      1,
    );
  });

  it("feeds confirmed canvas actions back into the model before the next tool", async () => {
    const turnInputs: Array<{ toolResults?: AgentModelToolResult[] }> = [];
    const adapter = createCanvasAckChainAdapter(turnInputs);
    const request: AgentModelSessionRequest = {
      system: [],
      initialMessages: [{ role: "user", content: "Update, then move the script" }],
      tools: [
        { name: "update_script", description: "Update a script", inputSchema: { type: "object" } },
        { name: "move_shape", description: "Move a shape", inputSchema: { type: "object" } },
      ],
      maxOutputTokens: 8192,
      disableParallelToolCalls: true,
      requiredToolName: "update_script",
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "test-user-id",
      model: adapter.identity.model,
      selectedSkillId: null,
      userMessage: {
        text: "Update, then move the script",
        content: [{ type: "text", content: "Update, then move the script" }],
      },
    });
    const pendingAcknowledgements: Promise<void>[] = [];
    const writeSSE = vi.fn(async (event: { event: string; data: string }) => {
      if (event.event !== "action") return;
      const action = JSON.parse(event.data) as {
        toolCallId: string;
        _type: string;
      };
      pendingAcknowledgements.push(
        new Promise<void>((resolve) => {
          setTimeout(() => {
            void db
              .insert(agentEvents)
              .values({
                runId,
                projectId,
                userId: "test-user-id",
                type: "tool_status",
                payload: {
                  toolCallId: action.toolCallId,
                  toolName: action._type,
                  status: "success",
                  mutatesCanvas: true,
                  costsCredits: false,
                },
              })
              .then(() => resolve());
          }, 50);
        }),
      );
    });
    const { aiService } = createMockServices();

    await runAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      adapter,
      request,
      runId,
      userMessageId,
      projectId,
      userId: "test-user-id",
      userMessage: "Update, then move the script",
      aiService,
      waitForCanvasActionAcknowledgements: true,
    });
    await Promise.all(pendingAcknowledgements);

    expect(turnInputs).toEqual([
      {},
      {
        toolResults: [
          {
            toolCallId: "portable-update",
            content: "[update_script] Canvas action succeeded",
            isError: false,
          },
        ],
      },
      {
        toolResults: [
          {
            toolCallId: "portable-move",
            content: "[move_shape] Canvas action succeeded",
            isError: false,
          },
        ],
      },
    ]);
    const [run] = await db
      .select({ status: agentRuns.status })
      .from(agentRuns)
      .where(eq(agentRuns.id, runId));
    expect(run.status).toBe("completed");
    expect(writeSSE.mock.calls.filter(([event]) => event.event === "action")).toHaveLength(2);
  });

  it("fails a provider turn that exceeds the runtime deadline", async () => {
    const adapter = createHangingAdapter();
    const request: AgentModelSessionRequest = {
      system: [],
      initialMessages: [{ role: "user", content: "Take forever" }],
      tools: [],
      maxOutputTokens: 8192,
      disableParallelToolCalls: false,
    };
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId: "test-user-id",
      model: adapter.identity.model,
      selectedSkillId: null,
      userMessage: {
        text: "Take forever",
        content: [{ type: "text", content: "Take forever" }],
      },
    });
    const { aiService } = createMockServices();

    await runAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE: vi.fn() },
      adapter,
      request,
      runId,
      userMessageId,
      projectId,
      userId: "test-user-id",
      userMessage: "Take forever",
      aiService,
      timeoutMs: 10,
    });

    const [run] = await db
      .select({ status: agentRuns.status })
      .from(agentRuns)
      .where(eq(agentRuns.id, runId));
    const events = await db
      .select({ type: agentEvents.type, payload: agentEvents.payload })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId));
    expect(run.status).toBe("failed");
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "error",
        payload: expect.objectContaining({ message: expect.stringContaining("timed out") }),
      }),
    );
  });
});

function createPortableAdapter(
  inputs: Array<{ toolResults?: AgentModelToolResult[] }>,
): AgentModelAdapter {
  let turnIndex = 0;
  return {
    identity: { provider: "fake-openai", protocol: "fake-responses", model: "portable-model" },
    createSession: () => ({
      streamTurn(input) {
        inputs.push(input.toolResults ? { toolResults: input.toolResults } : {});
        const currentTurn = turnIndex++;
        return {
          final: async () => completionForTurn(currentTurn),
          [Symbol.asyncIterator]: async function* () {
            yield {
              type: "text_delta" as const,
              text:
                currentTurn === 0
                  ? "<message>Moving the shape.</message>"
                  : "<message>Done.</message>",
            };
          },
        };
      },
    }),
  };
}

function completionForTurn(turnIndex: number): AgentModelCompletion {
  return {
    finishReason: turnIndex === 0 ? "tool_calls" : "stop",
    toolCalls:
      turnIndex === 0
        ? [
            {
              toolCallId: "portable-call-1",
              name: "move_shape",
              input: { shapeId: "shape:1", x: 10 },
            },
          ]
        : [],
    usage: turnIndex === 0 ? { inputTokens: 10, outputTokens: 5 } : { inputTokens: 10 },
    requestHash: String(turnIndex).repeat(64),
    timing: { firstChunkMs: 1, totalMs: 2 },
  };
}

function createAbortDuringDispatchAdapter(): AgentModelAdapter {
  return {
    identity: { provider: "fake-openai", protocol: "fake-responses", model: "portable-model" },
    createSession: () => ({
      streamTurn: () => ({
        final: async () => ({
          finishReason: "tool_calls",
          toolCalls: [
            {
              toolCallId: "portable-call-first",
              name: "move_shape",
              input: { shapeId: "shape:1", x: 10, y: 20 },
            },
            {
              toolCallId: "portable-call-second",
              name: "move_shape",
              input: { shapeId: "shape:2", x: 30, y: 40 },
            },
          ],
          usage: null,
          requestHash: "d".repeat(64),
          timing: { firstChunkMs: 1, totalMs: 2 },
        }),
        [Symbol.asyncIterator]: async function* () {
          yield { type: "text_delta" as const, text: "<message>Moving both shapes.</message>" };
        },
      }),
    }),
  };
}

function createCanvasAckChainAdapter(
  inputs: Array<{ toolResults?: AgentModelToolResult[] }>,
): AgentModelAdapter {
  let turnIndex = 0;
  return {
    identity: { provider: "fake-openai", protocol: "fake-responses", model: "portable-model" },
    createSession: () => ({
      streamTurn(input) {
        inputs.push(input.toolResults ? { toolResults: input.toolResults } : {});
        const currentTurn = turnIndex++;
        let toolCalls: AgentModelCompletion["toolCalls"] = [];
        let text = "<message>Done.</message>";
        if (currentTurn === 0) {
          toolCalls = [
            {
              toolCallId: "portable-update",
              name: "update_script",
              input: { shapeId: "shape:1", content: "Updated" },
            },
          ];
          text = "<message>Updating.</message>";
        } else if (currentTurn === 1) {
          toolCalls = [
            {
              toolCallId: "portable-move",
              name: "move_shape",
              input: { shapeId: "shape:1", x: 640, y: 320 },
            },
          ];
          text = "<message>Moving.</message>";
        }
        return {
          final: async () => ({
            finishReason: toolCalls.length > 0 ? "tool_calls" : "stop",
            toolCalls,
            usage: null,
            requestHash: String(currentTurn).repeat(64),
            timing: { firstChunkMs: 1, totalMs: 2 },
          }),
          [Symbol.asyncIterator]: async function* () {
            yield { type: "text_delta" as const, text };
          },
        };
      },
    }),
  };
}

function createHangingAdapter(): AgentModelAdapter {
  return {
    identity: { provider: "hanging", protocol: "test", model: "hanging-model" },
    createSession: () => ({
      streamTurn: ({ signal }) => {
        const completion = new Promise<AgentModelCompletion>((_resolve, reject) => {
          const abort = () => reject(new DOMException("Aborted", "AbortError"));
          if (signal?.aborted) abort();
          else signal?.addEventListener("abort", abort, { once: true });
        });
        return {
          final: () => completion,
          [Symbol.asyncIterator]() {
            return {
              async next() {
                await completion;
                return { done: true as const, value: undefined };
              },
            };
          },
        };
      },
    }),
  };
}
