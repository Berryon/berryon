import type { AgentEvent } from "@repo/shared";
import { db } from "../../db";
import { agentEvents, agentSteps } from "../../db/schema";
import { reconcileAgentGenerationTaskOutcomeTx } from "../../lib/agent-generation-task-outcome";
import type { AgentModelIdentity, AgentModelUsage } from "../../lib/agent-model/types";
import { buildCanvasChangePayload } from "./canvas-change-events";
import type { ContextBudgetTelemetry } from "./context-budget";
import type { ToolConfirmationRequest, ToolExecutionStatus } from "./emit-action";
import type { TurnResult } from "./stream-turn";
import { getAgentToolDefinition } from "./tool-registry";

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
}: PersistAgentTurnInput): Promise<void> {
  const eventRows = buildTurnEventRows({ runId, projectId, userId }, turnResult);

  await db.transaction(async (tx) => {
    await tx.insert(agentSteps).values({
      runId,
      turnIndex,
      provider: identity.provider,
      model: identity.model,
      responseContent: {
        rawText: turnResult.rawText,
        messageTexts: turnResult.messageTexts,
        toolUseBlocks: turnResult.toolUseBlocks,
        abortedAfterDispatch: turnResult.abortedAfterDispatch,
        finishReason: turnResult.completion.finishReason,
        providerFinishReason: turnResult.completion.providerFinishReason,
        protocolViolation: turnResult.protocolViolation,
        anomalies: turnResult.anomalies,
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

export async function writeAgentEvent<TType extends AgentEvent["type"]>(
  runId: string,
  projectId: string,
  userId: string,
  type: TType,
  payload: AgentEventPayload<TType>,
) {
  await db.insert(agentEvents).values({ runId, projectId, userId, type, payload });
}

function buildTurnEventRows(base: AgentEventBase, turnResult: TurnResult): AgentEventInsert[] {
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
  const confirmationByToolCallId = new Map(
    turnResult.confirmationRequests.map((request) => [request.toolCallId, request] as const),
  );
  const correlatedStatusIds = new Set<string>();
  const correlatedConfirmationIds = new Set<string>();

  for (const tool of turnResult.toolUseBlocks) {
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
        requiresConfirmation: definition?.requiresConfirmation,
      },
    });

    const status = statusByToolCallId.get(tool.toolUseId);
    if (status) {
      rows.push(buildToolStatusEvent(base, status));
      correlatedStatusIds.add(status.toolCallId);
    }
    const canvasChange = buildCanvasChangePayload(tool, status);
    if (canvasChange) rows.push({ ...base, type: "canvas_change", payload: canvasChange });

    const confirmation = confirmationByToolCallId.get(tool.toolUseId);
    if (confirmation) {
      rows.push(buildConfirmationEvent(base, confirmation));
      correlatedConfirmationIds.add(confirmation.toolCallId);
    }
  }

  for (const status of turnResult.toolStatuses) {
    if (!correlatedStatusIds.has(status.toolCallId)) rows.push(buildToolStatusEvent(base, status));
  }
  for (const confirmation of turnResult.confirmationRequests) {
    if (!correlatedConfirmationIds.has(confirmation.toolCallId)) {
      rows.push(buildConfirmationEvent(base, confirmation));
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
      taskId: status.taskId,
      mutatesCanvas: status.mutatesCanvas,
      costsCredits: status.costsCredits,
      requiresConfirmation: status.requiresConfirmation,
    },
  };
}

function buildConfirmationEvent(
  base: AgentEventBase,
  request: ToolConfirmationRequest,
): AgentEventInsert {
  return {
    ...base,
    type: "confirmation_request",
    payload: {
      confirmationId: request.confirmationId,
      status: "pending",
      toolCallId: request.toolCallId,
      toolName: request.toolName,
      toolInput: request.toolInput,
      generationOverrides: request.generationOverrides,
      title: request.title,
      message: request.message,
      confirmLabel: request.confirmLabel,
      cancelLabel: request.cancelLabel,
      destructive: request.destructive,
      estimatedCredits: request.estimatedCredits,
      estimatedCreditsRange: request.estimatedCreditsRange,
      costEstimateKind: request.costEstimateKind,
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
