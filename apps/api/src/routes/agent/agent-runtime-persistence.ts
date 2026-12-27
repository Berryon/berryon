import type { AgentEvent } from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { agentEvents, agentSteps } from "../../db/schema";
import { reconcileAgentGenerationTaskOutcomeTx } from "../../lib/agent-generation-task-outcome";
import type { AgentModelIdentity, AgentModelUsage } from "../../lib/agent-model/types";
import { buildCanvasChangePayload } from "./canvas-change-events";
import type { ContextBudgetTelemetry } from "./context-budget";
import type { ToolExecutionStatus } from "./emit-action";
import type { TurnResult } from "./stream-turn";
import { getAgentToolDefinition } from "./tool-registry";
import type { ToolUseAction } from "./tool-result";

type AgentEventPayload<TType extends AgentEvent["type"]> = Extract<
  AgentEvent,
  { type: TType }
>["payload"];

interface PersistAgentTurnInput {
  runId: string;
  turnIndex: number;
  projectId: string;
  userId: string;
  identity: AgentModelIdentity;
  turnResult: TurnResult;
  contextBudget?: ContextBudgetTelemetry;
  skipEventToolCallIds?: ReadonlySet<string>;
  skipEvents?: boolean;
}

type AgentEventInsert = typeof agentEvents.$inferInsert;
type AgentEventBase = Pick<AgentEventInsert, "runId" | "projectId" | "userId">;

export async function persistAgentTurn({
  runId,
  turnIndex,
  projectId,
  userId,
  identity,
  turnResult,
  contextBudget,
  skipEventToolCallIds,
  skipEvents = false,
}: PersistAgentTurnInput): Promise<void> {
  const eventRows = skipEvents
    ? []
    : buildTurnEventRows({ runId, projectId, userId }, turnResult, skipEventToolCallIds);

  await db.transaction(async (tx) => {
    await tx.insert(agentSteps).values({
      runId,
      turnIndex,
      provider: identity.provider,
      model: identity.model,
      responseContent: {
        rawText: turnResult.rawText,
        messageTexts: turnResult.messageTexts,
        modelToolUseBlocks: turnResult.completion.toolCalls,
        toolUseBlocks: turnResult.toolUseBlocks,
        toolResultTexts: turnResult.toolResultTexts,
        abortedAfterDispatch: turnResult.abortedAfterDispatch,
        finishReason: turnResult.completion.finishReason,
        providerFinishReason: turnResult.completion.providerFinishReason,
        protocolViolation: turnResult.protocolViolation,
        discarded: turnResult.discarded ?? Boolean(turnResult.protocolViolation),
        processorCorrections: turnResult.processorCorrections,
        rejectedToolNames: turnResult.rejectedToolNames,
        anomalies: turnResult.anomalies,
        timing: turnResult.completion.timing,
        modelIdentity: identity,
        contextBudget,
      },
      requestHash: turnResult.completion.requestHash,
      stopReason: turnResult.completion.finishReason,
      usage: buildStepUsage(turnResult.completion.usage, contextBudget),
    });
    if (eventRows.length > 0) await tx.insert(agentEvents).values(eventRows);
    const generationTaskIds = new Set(
      turnResult.toolStatuses.flatMap((status) => (status.taskId ? [status.taskId] : [])),
    );
    for (const taskId of generationTaskIds) {
      await reconcileAgentGenerationTaskOutcomeTx(tx, taskId);
    }
  });
}

export interface PersistedStepTelemetryUpdate {
  turnIndex: number;
  requestHash: string | null;
  usage: AgentModelUsage | null;
  processorCorrections?: string[];
}

export async function backfillPersistedStepTelemetry(input: {
  runId: string;
  updates: PersistedStepTelemetryUpdate[];
  contextBudget?: ContextBudgetTelemetry;
}): Promise<void> {
  if (input.updates.length === 0) return;

  await db.transaction(async (tx) => {
    for (const update of input.updates) {
      const mergedUsage = buildStepUsage(update.usage, input.contextBudget);
      const setValues: Record<string, unknown> = {};
      if (update.requestHash !== null) {
        setValues.requestHash = update.requestHash;
      }
      if (mergedUsage !== null) {
        setValues.usage = sql`coalesce(${agentSteps.usage}, '{}'::jsonb) || ${JSON.stringify(mergedUsage)}::jsonb`;
      }
      if (update.processorCorrections !== undefined) {
        setValues.responseContent = sql`jsonb_set(coalesce(${agentSteps.responseContent}, '{}'::jsonb), '{processorCorrections}', ${JSON.stringify(update.processorCorrections)}::jsonb, true)`;
      }
      if (Object.keys(setValues).length === 0) continue;

      await tx
        .update(agentSteps)
        .set(setValues)
        .where(and(eq(agentSteps.runId, input.runId), eq(agentSteps.turnIndex, update.turnIndex)));
    }
  });
}

type TurnEventTrace = Pick<
  TurnResult,
  "protocolViolation" | "messageTexts" | "toolUseBlocks" | "toolStatuses"
>;

export async function persistAgentTurnEvents(input: {
  runId: string;
  projectId: string;
  userId: string;
  turnResult: TurnEventTrace;
  skipEventToolCallIds?: ReadonlySet<string>;
}): Promise<void> {
  const rows = buildTurnEventRows(
    { runId: input.runId, projectId: input.projectId, userId: input.userId },
    input.turnResult,
    input.skipEventToolCallIds,
  );
  if (rows.length > 0) await db.insert(agentEvents).values(rows);
}

export async function writeAgentEvent<TType extends AgentEvent["type"]>(
  runId: string,
  projectId: string,
  userId: string,
  type: TType,
  payload: AgentEventPayload<TType>,
) {
  await db.insert(agentEvents).values({ runId, projectId, userId, type, payload });
}

export async function persistCanvasDispatch(input: {
  runId: string;
  projectId: string;
  userId: string;
  tool: ToolUseAction;
}) {
  const definition = getAgentToolDefinition(input.tool.name);
  const base = { runId: input.runId, projectId: input.projectId, userId: input.userId };
  await db.insert(agentEvents).values([
    {
      ...base,
      type: "tool_call",
      payload: {
        toolCallId: input.tool.toolUseId,
        toolName: input.tool.name,
        labelKey: definition?.renderHint.labelKey,
        input: input.tool.input,
        mutatesCanvas: definition?.mutatesCanvas,
        costsCredits: definition?.costsCredits,
      },
    },
    {
      ...base,
      type: "tool_status",
      payload: {
        toolCallId: input.tool.toolUseId,
        toolName: input.tool.name,
        status: "dispatched",
        labelKey: definition?.renderHint.labelKey,
        mutatesCanvas: definition?.mutatesCanvas,
        costsCredits: definition?.costsCredits,
      },
    },
  ]);
}

function buildTurnEventRows(
  base: AgentEventBase,
  turnResult: TurnEventTrace,
  skipToolCallIds?: ReadonlySet<string>,
): AgentEventInsert[] {
  const rows: AgentEventInsert[] = turnResult.protocolViolation
    ? []
    : turnResult.messageTexts.map((text) => ({
        ...base,
        type: "text_segment",
        payload: { role: "assistant", text },
      }));
  const statusByToolCallId = new Map(
    turnResult.toolStatuses.map((status) => [status.toolCallId, status] as const),
  );
  const correlatedStatusIds = new Set<string>();

  for (const tool of turnResult.toolUseBlocks) {
    if (skipToolCallIds?.has(tool.toolUseId)) {
      correlatedStatusIds.add(tool.toolUseId);
      continue;
    }
    const definition = getAgentToolDefinition(tool.name);
    rows.push({
      ...base,
      type: "tool_call",
      payload: {
        toolCallId: tool.toolUseId,
        toolName: tool.name,
        labelKey: definition?.renderHint.labelKey,
        input: tool.input,
        mutatesCanvas: definition?.mutatesCanvas,
        costsCredits: definition?.costsCredits,
      },
    });

    const status = statusByToolCallId.get(tool.toolUseId);
    if (status) {
      rows.push(buildToolStatusEvent(base, status));
      correlatedStatusIds.add(status.toolCallId);
    }
    const canvasChange = buildCanvasChangePayload(tool, status);
    if (canvasChange) rows.push({ ...base, type: "canvas_change", payload: canvasChange });
  }

  for (const status of turnResult.toolStatuses) {
    if (!skipToolCallIds?.has(status.toolCallId) && !correlatedStatusIds.has(status.toolCallId)) {
      rows.push(buildToolStatusEvent(base, status));
    }
  }
  return rows;
}

function buildToolStatusEvent(base: AgentEventBase, status: ToolExecutionStatus): AgentEventInsert {
  return {
    ...base,
    type: "tool_status",
    payload: {
      toolCallId: status.toolCallId,
      toolName: status.toolName,
      status: status.status,
      labelKey: status.labelKey,
      error: status.error,
      errorCode: status.errorCode,
      errorDetails: status.errorDetails,
      resultSummary: status.resultSummary,
      taskId: status.taskId,
      mutatesCanvas: status.mutatesCanvas,
      costsCredits: status.costsCredits,
    },
  };
}

function buildStepUsage(
  modelUsage: AgentModelUsage | null,
  contextBudget?: ContextBudgetTelemetry,
): Record<string, unknown> | null {
  if (!modelUsage && !contextBudget) return null;
  return {
    ...(typeof modelUsage?.inputTokens === "number" ? { inputTokens: modelUsage.inputTokens } : {}),
    ...(typeof modelUsage?.outputTokens === "number"
      ? { outputTokens: modelUsage.outputTokens }
      : {}),
    ...(typeof modelUsage?.cacheReadInputTokens === "number"
      ? { cacheReadInputTokens: modelUsage.cacheReadInputTokens }
      : {}),
    ...(typeof modelUsage?.cacheWriteInputTokens === "number"
      ? { cacheWriteInputTokens: modelUsage.cacheWriteInputTokens }
      : {}),
    ...(typeof modelUsage?.cacheMissInputTokens === "number"
      ? { cacheMissInputTokens: modelUsage.cacheMissInputTokens }
      : {}),
    ...(typeof modelUsage?.reasoningTokens === "number"
      ? { reasoningTokens: modelUsage.reasoningTokens }
      : {}),
    ...(modelUsage?.serverToolUse ? { serverToolUse: modelUsage.serverToolUse } : {}),
    ...(modelUsage?.calledAt ? { calledAt: modelUsage.calledAt } : {}),
    ...(contextBudget
      ? {
          estimatedContextTokens: contextBudget.estimatedInputTokens,
          contextChars: contextBudget.contextChars,
          contextTruncated: contextBudget.truncated,
          ...(typeof contextBudget.preflightMs === "number"
            ? { preflightMs: Math.round(contextBudget.preflightMs) }
            : {}),
        }
      : {}),
  };
}
