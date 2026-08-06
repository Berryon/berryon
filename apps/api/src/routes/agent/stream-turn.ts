/**
 * Executes one provider-neutral model turn, renders message deltas, and dispatches tools.
 */

import type {
  AgentModelCompletion,
  AgentModelIdentity,
  AgentModelSession,
  AgentModelToolResult,
} from "../../lib/agent-model/types";
import { appLogger } from "../../lib/logger";
import type { TurnLog } from "./agent-logger";
import type {
  EmitActionContext,
  ToolConfirmationRequest,
  ToolExecutionStatus,
} from "./emit-action";
import { emitPreparedToolAction, prepareToolAction } from "./emit-action";
import {
  type AgentProtocolViolation,
  createServerClaimFilteringWriter,
  detectAgentProtocolViolation,
  detectGenerationIntent,
} from "./protocol-guard";
import { AgentTextStreamParser } from "./stream-turn-parser";
import { buildToolConfirmationRequest } from "./tool-confirmation";
import { getAgentToolDefinition } from "./tool-registry";
import type { ToolUseAction, UntrustedToolUseCall } from "./tool-result";
import { buildTurnAnomalies } from "./turn-anomalies";

const streamLogger = appLogger.child({ component: "agent-stream-turn" });
const TOOL_ONLY_FALLBACK_MESSAGES: Record<string, string> = {
  arrange_shapes: "I'll arrange the canvas elements.",
  create_character: "I'll create a character.",
  create_script: "I'll create a script.",
  delete_shape: "I'll delete the element.",
  generate_image: "I'll generate an image.",
  generate_video: "I'll generate a video.",
  move_shape: "I'll move the element.",
  select_shape: "I'll select the element.",
  update_script: "I'll update the script.",
};

export type SSEStream = {
  writeSSE: (event: { event: string; data: string }) => Promise<void>;
  aborted: boolean;
};

interface AgentTurnTelemetry {
  systemPromptChars: number;
  messageCount: number;
  toolCount: number;
}

interface StreamAndEmitTurnInput {
  session: AgentModelSession;
  identity: AgentModelIdentity;
  stream: SSEStream;
  ctx: EmitActionContext;
  telemetry: AgentTurnTelemetry;
  allowedToolNames: ReadonlySet<string>;
  toolResults?: AgentModelToolResult[];
  userMessage?: string;
  /** Original user request used by the generation-promise guard; only set for the first turn. */
  intentUserMessage?: string;
  /** Force the provider's tool choice to a specific tool for this turn. */
  toolChoiceOverride?: string;
  abortSignal?: AbortSignal;
}

export interface TurnResult {
  shouldContinue: boolean;
  abortedAfterDispatch: boolean;
  messageTexts: string[];
  toolResultTexts: Array<{ toolCallId: string; text: string }>;
  rawText: string;
  toolUseBlocks: ToolUseAction[];
  toolStatuses: ToolExecutionStatus[];
  confirmationRequests: ToolConfirmationRequest[];
  protocolViolation?: AgentProtocolViolation | null;
  completion: AgentModelCompletion;
  turnLogData: Omit<TurnLog, "sessionId" | "turnIndex" | "timestamp" | "anomalies">;
  anomalies: string[];
}

export async function streamAndEmitTurn({
  session,
  identity,
  stream,
  ctx,
  telemetry,
  allowedToolNames,
  toolResults,
  userMessage,
  intentUserMessage,
  toolChoiceOverride,
  abortSignal,
}: StreamAndEmitTurnInput): Promise<TurnResult> {
  const toolResultTexts: Array<{ toolCallId: string; text: string }> = [];
  const turnCtx: EmitActionContext = { ...ctx, toolResultTexts };
  const bufferedTextEvents: Array<{ event: string; data: string }> = [];
  const textStream = createServerClaimFilteringWriter({
    writeSSE: (event) => {
      bufferedTextEvents.push(event);
      return Promise.resolve();
    },
  });
  const textParser = new AgentTextStreamParser(textStream);
  const modelTurn = session.streamTurn({
    toolResults,
    userMessage,
    toolChoiceOverride,
    signal: abortSignal,
  });

  for await (const event of modelTurn) {
    if (abortSignal?.aborted || stream.aborted) break;
    if (event.type === "text_delta") await textParser.push(event.text);
  }

  const completion = await modelTurn.final();
  throwIfTurnAborted(abortSignal, stream);
  const textResult = await textParser.finish();
  throwIfTurnAborted(abortSignal, stream);
  const untrustedToolCalls: UntrustedToolUseCall[] = completion.toolCalls.map((toolCall) => ({
    toolUseId: toolCall.toolCallId,
    name: toolCall.name,
    input: toolCall.input,
  }));
  const protocolViolation = detectAgentProtocolViolation({
    rawText: textResult.rawText,
    stopReason: completion.providerFinishReason ?? completion.finishReason,
    toolNames: untrustedToolCalls.map((tool) => tool.name),
    ...(intentUserMessage ? { userMessage: intentUserMessage } : {}),
  });

  if (!protocolViolation && textResult.messageTexts.length === 0 && untrustedToolCalls.length > 0) {
    const fallback = buildToolOnlyFallbackMessage(untrustedToolCalls);
    await textStream.writeSSE({ event: "text_segment_start", data: "{}" });
    await textStream.writeSSE({
      event: "message_delta",
      data: JSON.stringify({ text: fallback }),
    });
    await textStream.writeSSE({ event: "text_segment_end", data: "{}" });
    textResult.messageTexts.push(fallback);
    throwIfTurnAborted(abortSignal, stream);
  }
  await textStream.flush();

  if (!protocolViolation) {
    for (const event of bufferedTextEvents) await stream.writeSSE(event);
    throwIfTurnAborted(abortSignal, stream);
  }

  const execution = protocolViolation
    ? {
        toolUseBlocks: untrustedToolCalls.map(toPersistableToolUse),
        toolStatuses: [],
        confirmationRequests: [],
        abortedAfterDispatch: false,
      }
    : await executeToolCalls(untrustedToolCalls, stream, turnCtx, allowedToolNames, abortSignal);
  const { toolUseBlocks, toolStatuses, confirmationRequests, abortedAfterDispatch } = execution;
  const hasSubmittedAsyncGenerationTask = toolStatuses.some(
    (status) => status.status === "pending" && Boolean(status.generationTask),
  );
  const hasDispatchedClientAction = toolStatuses.some((status) => status.status === "dispatched");
  const shouldContinue =
    !protocolViolation &&
    confirmationRequests.length === 0 &&
    !hasSubmittedAsyncGenerationTask &&
    !hasDispatchedClientAction &&
    !abortedAfterDispatch &&
    completion.finishReason === "tool_calls" &&
    toolUseBlocks.length > 0;

  const stopReason = completion.finishReason;
  const turnLogData: Omit<TurnLog, "sessionId" | "turnIndex" | "timestamp" | "anomalies"> = {
    model: identity.model,
    systemPromptChars: telemetry.systemPromptChars,
    messageCount: telemetry.messageCount,
    toolCount: telemetry.toolCount,
    rawText: textResult.rawText,
    stopReason,
    ttfcMs: completion.timing.firstChunkMs,
    totalMs: completion.timing.totalMs,
    hasMessageTag: textResult.hasMessageTag,
    toolUseBlocks: toolUseBlocks.map((tool) => ({
      name: tool.name,
      inputKeys: Object.keys(tool.input),
    })),
    toolStatuses: toolStatuses.map((status) => ({
      name: status.toolName,
      status: status.status,
      taskId: status.taskId,
      hasGenerationTask: Boolean(status.generationTask),
      error: status.error,
    })),
    shouldContinue,
  };
  streamLogger.info(
    {
      requestHash: completion.requestHash,
      provider: identity.provider,
      protocol: identity.protocol,
      model: identity.model,
      totalMs: Math.round(completion.timing.totalMs),
      ttfcMs:
        completion.timing.firstChunkMs === null ? null : Math.round(completion.timing.firstChunkMs),
      toolNames: toolUseBlocks.map((tool) => tool.name),
      stopReason,
      shouldContinue,
      hasMessageTag: textResult.hasMessageTag,
      rawTextChars: textResult.rawText.length,
      messageCount: telemetry.messageCount,
      toolCount: telemetry.toolCount,
      asyncGenerationSubmitted: hasSubmittedAsyncGenerationTask,
      clientActionDispatched: hasDispatchedClientAction,
      protocolViolation,
    },
    "agent model turn completed",
  );
  streamLogger.debug(
    { requestHash: completion.requestHash, model: identity.model, rawText: textResult.rawText },
    "agent model raw text",
  );

  return {
    shouldContinue,
    abortedAfterDispatch,
    messageTexts: textResult.messageTexts,
    toolResultTexts,
    rawText: textResult.rawText,
    toolUseBlocks,
    toolStatuses,
    confirmationRequests,
    protocolViolation,
    completion,
    turnLogData,
    anomalies: buildTurnAnomalies({
      ...turnLogData,
      generationIntentIgnored:
        protocolViolation === "GENERATION_REQUESTED_WITHOUT_TOOL" ||
        (intentUserMessage !== undefined &&
          detectGenerationIntent(intentUserMessage) &&
          untrustedToolCalls.length === 0),
    }),
  };
}

function toPersistableToolUse(tool: UntrustedToolUseCall): ToolUseAction {
  const input =
    tool.input && typeof tool.input === "object" && !Array.isArray(tool.input)
      ? (tool.input as Record<string, unknown>)
      : {};
  return { ...tool, input };
}

async function executeToolCalls(
  tools: UntrustedToolUseCall[],
  stream: SSEStream,
  ctx: EmitActionContext,
  allowedToolNames: ReadonlySet<string>,
  abortSignal?: AbortSignal,
): Promise<{
  toolUseBlocks: ToolUseAction[];
  toolStatuses: ToolExecutionStatus[];
  confirmationRequests: ToolConfirmationRequest[];
  abortedAfterDispatch: boolean;
}> {
  const toolUseBlocks: ToolUseAction[] = [];
  const toolStatuses: ToolExecutionStatus[] = [];
  const confirmationRequests: ToolConfirmationRequest[] = [];
  let abortedAfterDispatch = false;

  for (const tool of tools) {
    throwIfTurnAborted(abortSignal, stream);
    const preparedResult = await prepareToolAction(tool, ctx, allowedToolNames);
    throwIfTurnAborted(abortSignal, stream);
    if (!preparedResult.success) {
      toolUseBlocks.push({ ...tool, input: {} });
      toolStatuses.push(preparedResult.status);
      continue;
    }

    const prepared = preparedResult.action;
    toolUseBlocks.push(prepared.tool);
    const confirmationRequest = buildToolConfirmationRequest(prepared.tool, {
      generationOverrides: ctx.generationOverrides,
    });
    if (!confirmationRequest) {
      throwIfTurnAborted(abortSignal, stream);
      toolStatuses.push(await emitPreparedToolAction(prepared, stream, ctx));
      if (isTurnAborted(abortSignal, stream)) {
        abortedAfterDispatch = true;
        break;
      }
      continue;
    }

    const definition = getAgentToolDefinition(tool.name);
    confirmationRequests.push(confirmationRequest);
    toolStatuses.push({
      toolCallId: tool.toolUseId,
      toolName: tool.name,
      status: "pending",
      labelKey: definition?.renderHint.labelKey,
      mutatesCanvas: definition?.mutatesCanvas,
      costsCredits: definition?.costsCredits,
      requiresConfirmation: true,
    });
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[${tool.name}] Waiting for user confirmation (${confirmationRequest.confirmationId}).`,
    });
  }

  return { toolUseBlocks, toolStatuses, confirmationRequests, abortedAfterDispatch };
}

function buildToolOnlyFallbackMessage(toolUseBlocks: UntrustedToolUseCall[]): string {
  if (toolUseBlocks.length === 1) {
    return TOOL_ONLY_FALLBACK_MESSAGES[toolUseBlocks[0].name] ?? "I'll run this action.";
  }
  return "I'll run these canvas actions.";
}

function createAbortError(): Error {
  const error = new Error("Agent model turn aborted");
  error.name = "AbortError";
  return error;
}

function throwIfTurnAborted(signal: AbortSignal | undefined, stream: SSEStream): void {
  if (isTurnAborted(signal, stream)) throw createAbortError();
}

function isTurnAborted(signal: AbortSignal | undefined, stream: SSEStream): boolean {
  return signal?.aborted === true || stream.aborted;
}
