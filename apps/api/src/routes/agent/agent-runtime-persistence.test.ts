import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../db";
import { agentEvents, agentRuns, agentSteps } from "../../db/schema";
import { createTestProject, createTestUser } from "../../test/setup";
import { backfillPersistedStepTelemetry, persistAgentTurn } from "./agent-runtime-persistence";
import type { TurnResult } from "./stream-turn";

describe("agent runtime event persistence", () => {
  let projectId = "";
  let runId = "";

  beforeEach(async () => {
    const user = await createTestUser({ id: "test-user-id" });
    projectId = (await createTestProject(user.id)).id;
    const [run] = await db
      .insert(agentRuns)
      .values({ projectId, userId: user.id, model: "test-model" })
      .returning({ id: agentRuns.id });
    runId = run.id;
  });

  it("persists preflight_ms into the step usage when context budget carries it", async () => {
    await persistAgentTurn({
      runId,
      turnIndex: 0,
      projectId,
      userId: "test-user-id",
      identity: { provider: "test", protocol: "test", model: "test-model" },
      turnResult: createTurnResult(),
      contextBudget: {
        estimatedInputTokens: 100,
        contextChars: 200,
        maxContextChars: 12000,
        shapeCount: 0,
        selectedShapeCount: 0,
        taskSummaryCount: 0,
        recentStepCount: 0,
        truncated: false,
        preflightMs: 321,
      },
    });

    const [step] = await db
      .select({ usage: agentSteps.usage })
      .from(agentSteps)
      .where(eq(agentSteps.runId, runId));
    expect(step?.usage).toMatchObject({ preflightMs: 321 });
  });

  it("persists a complete correlated turn trace atomically", async () => {
    await persistAgentTurn({
      runId,
      turnIndex: 0,
      projectId,
      userId: "test-user-id",
      identity: { provider: "test", protocol: "test", model: "test-model" },
      turnResult: createTurnResult(),
    });

    const events = await db
      .select({
        type: agentEvents.type,
        payload: agentEvents.payload,
      })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId));

    expect(events.filter((event) => event.type === "text_segment")).toHaveLength(2);
    expect(events.filter((event) => event.type === "tool_status")).toHaveLength(2);
    expect(events.filter((event) => event.type === "canvas_change")).toHaveLength(2);
    expect(
      events.find(
        (event) =>
          event.type === "tool_status" &&
          (event.payload as { toolCallId?: string }).toolCallId === "call-1",
      )?.payload,
    ).toMatchObject({
      resultSummary: {
        shapeCount: 1,
        shapes: [{ shapeId: "shape:1", type: "image", artifactIntent: "final product" }],
      },
    });
    expect(
      events.filter((event) => event.type === "tool_call").map((event) => event.payload),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ toolCallId: "call-1" }),
        expect.objectContaining({ toolCallId: "call-2" }),
      ]),
    );

    const [step] = await db
      .select({ responseContent: agentSteps.responseContent })
      .from(agentSteps)
      .where(eq(agentSteps.runId, runId));
    const responseContent = step?.responseContent as {
      anomalies: string[];
      modelToolUseBlocks: Array<{ input: Record<string, unknown> }>;
      processorCorrections: string[];
      toolUseBlocks: Array<{ input: Record<string, unknown> }>;
    } | null;
    expect(responseContent?.anomalies).toEqual([]);
    expect(responseContent).toMatchObject({ timing: { firstChunkMs: 1, totalMs: 2 } });
    expect(responseContent?.processorCorrections).toEqual(["REQUIRED_TOOL_MISSING"]);
    expect(responseContent?.modelToolUseBlocks[0]?.input).toEqual({
      shapeId: "shape:1",
      relative: { placement: "above", targetShapeIds: ["shape:2"], gap: 32 },
    });
    expect(responseContent?.toolUseBlocks[0]?.input).toEqual({
      shapeId: "shape:1",
      x: 10,
      y: 20,
    });
  });

  it("backfills usage, requestHash, and processorCorrections only on existing rows without emitting events", async () => {
    const initialTurn = createTurnResult();
    initialTurn.completion.usage = null;
    initialTurn.completion.requestHash = "0".repeat(64);
    initialTurn.processorCorrections = [];
    const contextBudget = {
      estimatedInputTokens: 120,
      contextChars: 240,
      maxContextChars: 12000,
      shapeCount: 1,
      selectedShapeCount: 0,
      taskSummaryCount: 0,
      recentStepCount: 0,
      truncated: false,
      preflightMs: 42,
    };

    await persistAgentTurn({
      runId,
      turnIndex: 0,
      projectId,
      userId: "test-user-id",
      identity: { provider: "test", protocol: "test", model: "test-model" },
      turnResult: initialTurn,
      contextBudget,
    });
    const eventsBefore = await db.select().from(agentEvents).where(eq(agentEvents.runId, runId));

    await backfillPersistedStepTelemetry({
      runId,
      contextBudget,
      updates: [
        {
          turnIndex: 0,
          requestHash: "a".repeat(64),
          usage: {
            inputTokens: 250,
            outputTokens: 35,
            cacheReadInputTokens: 100,
            cacheMissInputTokens: 150,
            reasoningTokens: 12,
            serverToolUse: { toolSearch: 1, toolFetch: 2 },
          },
          processorCorrections: ["IMAGE_OUTPUT_COUNT_MISMATCH"],
        },
        {
          turnIndex: 1,
          requestHash: "b".repeat(64),
          usage: { inputTokens: 10, outputTokens: 5 },
          processorCorrections: [],
        },
      ],
    });

    const rows = await db.select().from(agentSteps).where(eq(agentSteps.runId, runId));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      turnIndex: 0,
      requestHash: "a".repeat(64),
      usage: {
        inputTokens: 250,
        outputTokens: 35,
        cacheReadInputTokens: 100,
        cacheMissInputTokens: 150,
        reasoningTokens: 12,
        serverToolUse: { toolSearch: 1, toolFetch: 2 },
        estimatedContextTokens: 120,
        preflightMs: 42,
      },
      responseContent: {
        rawText: initialTurn.rawText,
        processorCorrections: ["IMAGE_OUTPUT_COUNT_MISMATCH"],
      },
    });
    const eventsAfter = await db.select().from(agentEvents).where(eq(agentEvents.runId, runId));
    expect(eventsAfter).toEqual(eventsBefore);
  });
});

function createTurnResult(): TurnResult {
  const toolUseBlocks = [
    {
      toolUseId: "call-1",
      name: "move_shape" as const,
      input: { shapeId: "shape:1", x: 10, y: 20 },
    },
    {
      toolUseId: "call-2",
      name: "move_shape" as const,
      input: { shapeId: "shape:2", x: 30, y: 40 },
    },
  ];
  const toolStatuses = toolUseBlocks.map((tool, index) => ({
    toolCallId: tool.toolUseId,
    toolName: tool.name,
    status: "success" as const,
    mutatesCanvas: true,
    costsCredits: false,
    ...(index === 0
      ? {
          resultSummary: {
            shapeCount: 1,
            shapes: [{ shapeId: "shape:1", type: "image", artifactIntent: "final product" }],
          },
        }
      : {}),
  }));
  return {
    shouldContinue: true,
    abortedAfterDispatch: false,
    messageTexts: ["First segment.", "Second segment."],
    toolResultTexts: [
      { toolCallId: "call-1", text: "Moved shape:1" },
      { toolCallId: "call-2", text: "Moved shape:2" },
    ],
    rawText: "<message>First segment.</message><message>Second segment.</message>",
    toolUseBlocks,
    toolStatuses,
    processorCorrections: ["REQUIRED_TOOL_MISSING"],
    completion: {
      finishReason: "tool_calls",
      toolCalls: [
        {
          toolCallId: "call-1",
          name: "move_shape",
          input: {
            shapeId: "shape:1",
            relative: { placement: "above", targetShapeIds: ["shape:2"], gap: 32 },
          },
        },
        {
          toolCallId: "call-2",
          name: "move_shape",
          input: { shapeId: "shape:2", x: 30, y: 40 },
        },
      ],
      usage: { inputTokens: 10, outputTokens: 5 },
      requestHash: "e".repeat(64),
      timing: { firstChunkMs: 1, totalMs: 2 },
    },
    anomalies: [],
    turnLogData: {
      model: "test-model",
      systemPromptChars: 10,
      messageCount: 1,
      toolCount: 1,
      rawText: "<message>First segment.</message><message>Second segment.</message>",
      stopReason: "tool_calls",
      ttfcMs: 1,
      totalMs: 2,
      hasMessageTag: true,
      toolUseBlocks: toolUseBlocks.map((tool) => ({
        name: tool.name,
        inputKeys: Object.keys(tool.input),
      })),
      toolStatuses: toolStatuses.map((status) => ({
        name: status.toolName,
        status: status.status,
        hasGenerationTask: false,
      })),
      shouldContinue: true,
    },
  };
}
