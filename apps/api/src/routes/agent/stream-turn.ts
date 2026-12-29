/**
 * Executes one provider-neutral model turn, renders message deltas, and dispatches tools.
 */

import type {
  AgentModelCompletion,
  AgentModelIdentity,
  AgentModelSession,
  AgentModelToolResult,
  AgentTextMessage,
} from "../../lib/agent-model/types";
import { appLogger } from "../../lib/logger";
import type { TurnLog } from "./agent-logger";
import { extractCommittedConstraintAnchors, requiresDesignReview } from "./definition-tool-guard";
import { loadProjectDeliverables } from "./deliverables/ledger";
import { describeProgress, isInventoryReply, renderInventory } from "./deliverables/progress";
import type { EmitActionContext, ToolExecutionStatus } from "./emit-action";
import {
  DECOMPOSITION_MODE_REQUIRED,
  emitPreparedToolAction,
  prepareToolAction,
} from "./emit-action";
import { generationPolicyNotice, isGenerationPolicyBlock } from "./generation-policy";
import { REFERENCE_LIMIT_EXCEEDED, REFERENCE_NOT_FOUND } from "./image-reference-recovery";
import {
  type ActionEvidence,
  GENERATION_TOOL_NAMES,
  reviewStep,
  type ToolReviewScope,
} from "./output-review";
import {
  type AgentProtocolViolation,
  containsInternalCanvasMetadata,
  createServerClaimFilteringWriter,
  detectAgentProtocolViolation,
} from "./protocol-guard";
import { type CopyLanguageHint, chineseCopyFor } from "./response-language";
import { AgentTextStreamParser } from "./stream-turn-parser";
import type { ToolUseAction, UntrustedToolUseCall } from "./tool-result";
import { buildTurnAnomalies } from "./turn-anomalies";

const streamLogger = appLogger.child({ component: "agent-stream-turn" });
const TOOL_ONLY_FALLBACK_MESSAGES: Record<string, string> = {
  arrange_shapes: "I'll arrange the canvas elements.",
  create_character: "I'll generate the character image.",
  create_script: "I'll create a script.",
  decompose_image: "I'll separate the image into layers.",
  generate_image: "I'll generate the image.",
  generate_video: "I'll generate the video.",
  move_shape: "I'll move the element.",
  select_shape: "I'll select the element.",
  update_script: "I'll update the script.",
};
const TOOL_ONLY_FALLBACK_MESSAGES_ZH: Record<string, string> = {
  arrange_shapes: "我来整理画布元素。",
  create_character: "我来生成角色图片。",
  create_script: "我来创建这张文字卡片。",
  decompose_image: "我来拆分图片图层。",
  generate_image: "我来生成图片。",
  generate_video: "我来生成视频。",
  move_shape: "我来移动这个元素。",
  select_shape: "我来选中这个元素。",
  update_script: "我来更新这张文字卡片。",
};
const TOOL_ONLY_COMPLETION_MESSAGES: Record<string, string> = {
  arrange_shapes: "The canvas elements are arranged.",
  create_character: "The character image is ready.",
  create_script: "The script is created.",
  move_shape: "The element is moved.",
  select_shape: "The element is selected.",
  update_script: "The script is updated.",
  edit_flow: "The canvas is updated.",
  edit_film: "The film is updated.",
  request_film_audio: "The audio request is on the card.",
  edit_media: "Media edit prepared.",
  run_nodes: "The generation request is on the card.",
};
const TOOL_ONLY_COMPLETION_MESSAGES_ZH: Record<string, string> = {
  arrange_shapes: "画布元素已整理。",
  create_character: "角色图片已生成。",
  create_script: "文字卡片已创建。",
  move_shape: "元素已移动。",
  select_shape: "元素已选中。",
  update_script: "文字卡片已更新。",
  edit_flow: "画布已更新。",
  edit_film: "影片已更新。",
  request_film_audio: "音频请求已放到确认卡上。",
  edit_media: "已准备好素材编辑请求。",
  run_nodes: "生成请求已放到确认卡上。",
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
  allowLanguageCorrection?: boolean;
  priorTools?: ToolReviewScope;
  evidence?: ActionEvidence[];
  deliverableLedger?: import("./deliverables/progress").PackProgress[];
  session: AgentModelSession;
  identity: AgentModelIdentity;
  stream: SSEStream;
  ctx: EmitActionContext;
  telemetry: AgentTurnTelemetry;
  allowedToolNames: ReadonlySet<string>;
  toolResults?: AgentModelToolResult[];
  userMessage?: string;
  userMessages?: AgentTextMessage[];
  fallbackLanguageText?: string;
  requiredToolName?: string;
  priorToolSignatures?: ReadonlySet<string>;
  abortSignal?: AbortSignal;
}

export interface AgentTurnCompletion extends AgentModelCompletion {
  timing: AgentModelCompletion["timing"] & {
    modelMs?: number;
    toolMs?: number;
    clearanceWaitMs?: number;
  };
}

export interface TurnResult {
  shouldContinue: boolean;
  abortedAfterDispatch: boolean;
  messageTexts: string[];
  toolResultTexts: Array<{ toolCallId: string; text: string }>;
  rawText: string;
  toolUseBlocks: ToolUseAction[];
  toolStatuses: ToolExecutionStatus[];
  protocolViolation?: AgentProtocolViolation | null;
  /** Rejected by protocol checks or output processors: recorded, never billed. */
  discarded?: boolean;
  processorCorrections?: string[];
  rejectedToolNames?: string[];
  completion: AgentTurnCompletion;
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
  userMessages,
  deliverableLedger,
  allowLanguageCorrection = true,
  priorTools,
  evidence = [],
  fallbackLanguageText,
  requiredToolName,
  priorToolSignatures,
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
    userMessages,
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
  let protocolViolation = detectAgentProtocolViolation({
    deliverableLedger,
    rawText: textResult.rawText,
    stopReason: completion.providerFinishReason ?? completion.finishReason,
    toolNames: untrustedToolCalls.map((tool) => tool.name),
    requiredToolName,
  });
  if (!protocolViolation && ctx.reviewOutput) {
    const calls = completion.toolCalls.map((call) => ({
      toolName: call.name,
      toolCallId: call.toolCallId,
      args: call.input,
    }));
    const constraints = extractCommittedConstraintAnchors(ctx.canvasContext);
    protocolViolation = await reviewStep(
      {
        reply: textResult.rawText,
        calls,
        userMessage: ctx.userMessage ?? userMessage ?? "",
        previousUserContext: calls.length ? ctx.trustedUserText?.slice(-4096) : undefined,
        evidence,
        priorTools,
        language: allowLanguageCorrection ? ctx.responseLanguage : undefined,
        ledgerAvailable: Boolean(deliverableLedger),
        constraints,
      },
      ctx.reviewOutput,
    );
    if (!protocolViolation)
      ctx.documentReceipts?.record(
        calls.filter((call) => requiresDesignReview(call.toolName, constraints)),
        constraints,
      );
  }
  throwIfTurnAborted(abortSignal, stream);
  const repeatsOnlyCompletedActions =
    untrustedToolCalls.length > 0 &&
    untrustedToolCalls.every((tool) =>
      priorToolSignatures?.has(buildToolActionSignature(toPersistableToolUse(tool))),
    );

  if (
    !protocolViolation &&
    !repeatsOnlyCompletedActions &&
    textResult.messageTexts.length === 0 &&
    untrustedToolCalls.length > 0
  ) {
    const fallback = buildToolOnlyFallbackMessage(
      untrustedToolCalls,
      ctx.responseLanguage ?? fallbackLanguageText ?? userMessage,
    );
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

  // Policy or reference validation can reject an entire batch. Hold its narration until we know the outcome.
  const holdNarration = untrustedToolCalls.some((call) => {
    const { input } = toPersistableToolUse(call);
    return (
      ctx.referenceRecovery ||
      GENERATION_TOOL_NAMES.has(call.name) ||
      "referenceIds" in input ||
      "referenceId" in input ||
      "preserveReferenceId" in input
    );
  });
  let textPublished = false;
  const publishText = async () => {
    if (textPublished) return;
    textPublished = true;
    if (deliverableLedger && isInventoryReply(textResult.rawText)) {
      const current = await loadProjectDeliverables({ projectId: ctx.projectId }, ctx.userId);
      textResult.messageTexts = [
        renderInventory(
          current.map(describeProgress),
          textResult.rawText,
          ctx.responseLanguage ?? fallbackLanguageText ?? userMessage,
        ),
      ];
      await publishMessage(stream, textResult.messageTexts[0]!);
    } else if (containsInternalCanvasMetadata(textResult.rawText)) {
      for (const text of textResult.messageTexts) await publishMessage(stream, text);
    } else {
      for (const event of bufferedTextEvents) await stream.writeSSE(event);
    }
  };
  // A single accepted task can safely release the text before its action events.
  // With siblings, wait for the entire batch in case a later call is blocked.
  if (!protocolViolation && holdNarration && untrustedToolCalls.length === 1) {
    turnCtx.beforeGenerationReceipt = publishText;
  }
  if (!protocolViolation && !holdNarration) {
    await publishText();
    throwIfTurnAborted(abortSignal, stream);
  }

  const execution = protocolViolation
    ? {
        toolUseBlocks: untrustedToolCalls.map(toPersistableToolUse),
        toolStatuses: [],
        abortedAfterDispatch: false,
      }
    : await executeToolCalls(
        untrustedToolCalls,
        stream,
        turnCtx,
        allowedToolNames,
        priorToolSignatures,
        abortSignal,
      );
  ctx.referenceRecovery = turnCtx.referenceRecovery;
  const { toolUseBlocks, toolStatuses, abortedAfterDispatch } = execution;
  const decompositionFailure = toolStatuses.find(
    (status) =>
      status.errorCode === DECOMPOSITION_MODE_REQUIRED ||
      status.resultSummary?.submissionFailed === true,
  );
  const policyBlocked = toolStatuses.some(isGenerationPolicyBlock);
  if (policyBlocked) {
    const message = generationPolicyNotice(
      ctx.responseLanguage ?? fallbackLanguageText ?? userMessage ?? "",
      toolStatuses.some((status) => status.generationTask),
    );
    textResult.messageTexts = [message];
    await publishMessage(stream, message);
  } else if (decompositionFailure) {
    const message =
      decompositionFailure.resultSummary?.submissionFailed === true
        ? decompositionFailure.error
        : toolResultTexts.find(({ toolCallId }) => toolCallId === decompositionFailure.toolCallId)
            ?.text;
    textResult.messageTexts = message ? [message] : [];
    if (message) await publishMessage(stream, message);
  } else if (!protocolViolation && holdNarration) {
    const referenceFailed = toolStatuses.some(
      ({ errorCode }) =>
        errorCode === REFERENCE_NOT_FOUND ||
        errorCode === REFERENCE_LIMIT_EXCEEDED ||
        errorCode === "MODEL_EDIT_TARGET_CHANGED",
    );
    if (referenceFailed || abortedAfterDispatch) textResult.messageTexts = [];
    else await publishText();
  }
  const hasSubmittedAsyncGenerationTask = toolStatuses.some(
    (status) => status.status === "pending" && Boolean(status.generationTask),
  );
  const hasDispatchedClientAction = toolStatuses.some((status) => status.status === "dispatched");
  const shouldContinue =
    !protocolViolation &&
    !policyBlocked &&
    !decompositionFailure &&
    !ctx.referenceRecovery?.exhausted &&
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
    messageTexts: protocolViolation ? [] : textResult.messageTexts,
    toolResultTexts,
    rawText: textResult.rawText,
    toolUseBlocks,
    toolStatuses,
    protocolViolation,
    completion,
    turnLogData,
    anomalies: buildTurnAnomalies(turnLogData),
  };
}

async function publishMessage(stream: SSEStream, text: string) {
  await stream.writeSSE({ event: "text_segment_start", data: "{}" });
  await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text }) });
  await stream.writeSSE({ event: "text_segment_end", data: "{}" });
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
  priorToolSignatures?: ReadonlySet<string>,
  abortSignal?: AbortSignal,
): Promise<{
  toolUseBlocks: ToolUseAction[];
  toolStatuses: ToolExecutionStatus[];
  abortedAfterDispatch: boolean;
}> {
  const toolUseBlocks: ToolUseAction[] = [];
  const toolStatuses: ToolExecutionStatus[] = [];
  let abortedAfterDispatch = false;

  for (const tool of tools) {
    throwIfTurnAborted(abortSignal, stream);
    const preparedResult = await prepareToolAction(tool, ctx, allowedToolNames);
    throwIfTurnAborted(abortSignal, stream);
    if (!preparedResult.success) {
      toolUseBlocks.push({ ...tool, input: {} });
      toolStatuses.push(preparedResult.status);
      if (preparedResult.status.errorCode === DECOMPOSITION_MODE_REQUIRED) break;
      continue;
    }

    const prepared = preparedResult.action;
    toolUseBlocks.push(prepared.tool);
    if (priorToolSignatures?.has(buildToolActionSignature(prepared.tool))) {
      ctx.toolResultTexts.push({
        toolCallId: prepared.tool.toolUseId,
        text: `[${prepared.tool.name}] This action scope already succeeded in the current request; do not call it again.`,
      });
      toolStatuses.push({
        ...prepared.baseStatus,
        status: "success",
        duplicate: true,
      });
      continue;
    }
    throwIfTurnAborted(abortSignal, stream);
    const status = await emitPreparedToolAction(prepared, stream, ctx);
    toolStatuses.push(status);
    if (isTurnAborted(abortSignal, stream)) {
      abortedAfterDispatch = true;
      break;
    }
    if (
      isGenerationPolicyBlock(status) ||
      ctx.referenceRecovery?.exhausted ||
      status.generationTask?.operation === "decompose" ||
      status.resultSummary?.submissionFailed === true
    )
      break;
  }

  return { toolUseBlocks, toolStatuses, abortedAfterDispatch };
}

export function buildToolActionSignature(tool: Pick<ToolUseAction, "name" | "input">): string {
  if (tool.name === "arrange_shapes") {
    const positions = Array.isArray(tool.input.positions) ? tool.input.positions : [];
    const shapeIds = positions
      .flatMap((position) =>
        position &&
        typeof position === "object" &&
        "shapeId" in position &&
        typeof position.shapeId === "string"
          ? [position.shapeId]
          : [],
      )
      .sort();
    return `${tool.name}:${JSON.stringify(shapeIds)}`;
  }
  return `${tool.name}:${JSON.stringify(tool.input)}`;
}

export function buildToolOnlyFallbackMessage(
  toolUseBlocks: UntrustedToolUseCall[],
  languageText?: CopyLanguageHint,
  completed = false,
): string {
  const usesChinese = chineseCopyFor(languageText);
  const messages = completed
    ? usesChinese
      ? TOOL_ONLY_COMPLETION_MESSAGES_ZH
      : TOOL_ONLY_COMPLETION_MESSAGES
    : usesChinese
      ? TOOL_ONLY_FALLBACK_MESSAGES_ZH
      : TOOL_ONLY_FALLBACK_MESSAGES;
  if (toolUseBlocks.length === 1) {
    const message = messages[toolUseBlocks[0].name];
    if (message) return message;
    if (completed) return usesChinese ? "操作已完成。" : "The action is complete.";
    return usesChinese ? "我来执行这个操作。" : "I'll run this action.";
  }
  if (completed) return usesChinese ? "画布操作已完成。" : "The canvas actions are complete.";
  return usesChinese ? "我来执行这些画布操作。" : "I'll run these canvas actions.";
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
