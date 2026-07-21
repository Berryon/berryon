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
import { AgentTextStreamParser } from "./stream-turn-parser";
import { buildToolConfirmationRequest } from "./tool-confirmation";
import { getAgentToolDefinition } from "./tool-registry";
import type { ToolUseAction, UntrustedToolUseCall } from "./tool-result";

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
  completion: AgentModelCompletion;
  turnLogData: Omit<TurnLog, "sessionId" | "turnIndex" | "timestamp" | "anomalies">;
}

export async function streamAndEmitTurn({
  session,
  identity,
  stream,
  ctx,
  telemetry,
  allowedToolNames,
  toolResults,
  abortSignal,
}: StreamAndEmitTurnInput): Promise<TurnResult> {
  const toolResultTexts: Array<{ toolCallId: string; text: string }> = [];
  const turnCtx: EmitActionContext = { ...ctx, toolResultTexts };
  const textParser = new AgentTextStreamParser(stream);
  const modelTurn = session.streamTurn({ toolResults, signal: abortSignal });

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

  if (textResult.messageTexts.length === 0 && untrustedToolCalls.length > 0) {
    const fallback = buildToolOnlyFallbackMessage(untrustedToolCalls);
    await stream.writeSSE({ event: "text_segment_start", data: "{}" });
    await stream.writeSSE({
      event: "message_delta",
      data: JSON.stringify({ text: fallback }),
    });
    await stream.writeSSE({ event: "text_segment_end", data: "{}" });
    textResult.messageTexts.push(fallback);
    throwIfTurnAborted(abortSignal, stream);
  }

  const { toolUseBlocks, toolStatuses, confirmationRequests, abortedAfterDispatch } =
    await executeToolCalls(untrustedToolCalls, stream, turnCtx, allowedToolNames, abortSignal);
  const hasSubmittedAsyncGenerationTask = toolStatuses.some(
    (status) => status.status === "pending" && Boolean(status.generationTask),
  );
  const shouldContinue =
    confirmationRequests.length === 0 &&
    !hasSubmittedAsyncGenerationTask &&
    !abortedAfterDispatch &&
    completion.finishReason === "tool_calls" &&
    toolUseBlocks.length > 0;

  const stopReason = completion.finishReason;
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
    completion,
    turnLogData: {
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
    },
  };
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
