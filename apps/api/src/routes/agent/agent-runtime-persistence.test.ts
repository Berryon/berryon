import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../db";
import { agentEvents, agentRuns, agentSteps } from "../../db/schema";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { persistAgentTurn } from "./agent-runtime-persistence";
import type { TurnResult } from "./stream-turn";

describe("agent runtime event persistence", () => {
  let projectId = "";
  let runId = "";

  beforeEach(async () => {
    await cleanupDatabase();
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
    } | null;
    expect(responseContent?.anomalies).toEqual([]);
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
  const toolStatuses = toolUseBlocks.map((tool) => ({
    toolCallId: tool.toolUseId,
    toolName: tool.name,
    status: "success" as const,
    mutatesCanvas: true,
    costsCredits: false,
    requiresConfirmation: false,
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
    confirmationRequests: [],
    completion: {
      finishReason: "tool_calls",
      toolCalls: toolUseBlocks.map((tool) => ({
        toolCallId: tool.toolUseId,
        name: tool.name,
        input: tool.input,
      })),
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
