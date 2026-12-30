import { createHash } from "node:crypto";
import type { Agent, IterationCompleteContext } from "@mastra/core/agent";
import { isValidationError } from "@mastra/core/tools";
import {
  type AgentContextInput,
  type AgentInsufficientBalance,
  formatBalanceUsd,
} from "@repo/shared";
import type { ModelMessage } from "ai";
import type {
  AgentModelFinishReason,
  AgentModelIdentity,
  AgentModelSessionRequest,
  AgentModelUsage,
} from "../../lib/agent-model/types";
import { readStepUsage, type StepUsageSource } from "../../lib/agent-model/usage";
import type { AgentVisibleTextBoundary } from "./agent-visible-text";
import { isInventoryReply } from "./deliverables/progress";
import { MODEL_TOOL_INPUT_INVALID, type ToolExecutionStatus } from "./emit-action";
import { flowCanvasTools } from "./flow-tools";
import {
  createServerClaimFilteringWriter,
  stripServerGenerationTaskClaims,
} from "./protocol-guard";
import { type CopyLanguageHint, chineseCopyFor } from "./response-language";
import {
  type AgentTurnCompletion,
  buildToolOnlyFallbackMessage,
  type SSEStream,
  type TurnResult,
} from "./stream-turn";
import { AgentTextStreamParser, type AgentTextStreamResult } from "./stream-turn-parser";
import { getAgentToolDefinition } from "./tool-registry";
import type { ToolUseAction } from "./tool-result";
import { SEARCH_TOOLS_LABEL_KEY, SEARCH_TOOLS_NAME } from "./tool-search";
import { buildTurnAnomalies } from "./turn-anomalies";

export interface ToolRecord {
  tool: ToolUseAction;
  status: ToolExecutionStatus;
  resultText: string;
  clearanceWaitMs?: number;
}

const NATIVE_SKILL_TOOLS = new Set(["skill", "skill_read", "skill_search", SEARCH_TOOLS_NAME]);

export function isNativeSkillTool(name: string) {
  return NATIVE_SKILL_TOOLS.has(name);
}

// Native Mastra tools bypass the business-tool adapter; retain their real call/result IDs.
export function recordNativeSkillResults(
  iteration: IterationCompleteContext,
  records: ToolRecord[],
) {
  let activatedSkill: string | undefined;
  for (const result of iteration.toolResults) {
    if (
      !isNativeSkillTool(result.name) ||
      records.some((record) => record.tool.toolUseId === result.id)
    )
      continue;
    const call = iteration.toolCalls.find((tool) => tool.id === result.id);
    if (!call) continue;
    if (call.name === "skill" && !result.error && typeof call.args?.name === "string") {
      activatedSkill = call.args.name;
    }
    records.push({
      tool: { toolUseId: call.id, name: call.name, input: call.args },
      status: {
        toolCallId: call.id,
        toolName: call.name,
        ...(call.name === SEARCH_TOOLS_NAME ? { labelKey: SEARCH_TOOLS_LABEL_KEY } : {}),
        status: result.error ? "error" : "success",
        ...(result.error ? { error: result.error.message } : {}),
        mutatesCanvas: false,
        costsCredits: false,
      },
      resultText:
        typeof result.result === "string" ? result.result : JSON.stringify(result.result ?? null),
    });
  }
  return activatedSkill;
}

// Mastra rejects schema-invalid input before the business-tool adapter runs, so record it here.
export function recordRejectedToolInputs(
  iteration: IterationCompleteContext,
  records: ToolRecord[],
): ToolRecord[] {
  const rejected: ToolRecord[] = [];
  for (const result of iteration.toolResults) {
    if (
      !isValidationError(result.result) ||
      records.some((record) => record.tool.toolUseId === result.id)
    )
      continue;
    const call = iteration.toolCalls.find((tool) => tool.id === result.id);
    if (!call) continue;
    const definition = getAgentToolDefinition(call.name);
    const record: ToolRecord = {
      tool: { toolUseId: call.id, name: call.name, input: call.args },
      status: {
        toolCallId: call.id,
        toolName: call.name,
        labelKey: definition?.renderHint.labelKey,
        mutatesCanvas: definition?.mutatesCanvas,
        costsCredits: definition?.costsCredits,
        status: "error",
        error: `Invalid input for tool ${call.name}`,
        errorCode: MODEL_TOOL_INPUT_INVALID,
      },
      resultText: result.result.message,
    };
    records.push(record);
    rejected.push(record);
  }
  return rejected;
}

export interface IterationSnapshot extends IterationCompleteContext {
  durationMs: number;
  startedAt?: number;
  /** Wall-clock time the model call finished, in epoch ms. Prices the step. */
  completedAt?: number;
}

const CONTENT_STREAM_CHUNK_TYPES = new Set([
  "text-delta",
  "reasoning-delta",
  "redacted-reasoning",
  "reasoning-file",
  "file",
  "tool-call",
  "tool-call-input-streaming-start",
  "tool-call-delta",
  "tool-call-suspended",
  "tool-input-start",
  "tool-input-delta",
  "object",
  "object-result",
]);

export function isContentStreamChunk(chunkType: string): boolean {
  return CONTENT_STREAM_CHUNK_TYPES.has(chunkType);
}

export function recordStreamStepChunk(
  chunkType: string,
  stepIndex: number,
  stepFirstChunks: Array<number | null>,
  now = performance.now(),
): number {
  if (chunkType === "step-finish") {
    if (stepFirstChunks[stepIndex] === undefined) {
      stepFirstChunks[stepIndex] = null;
    }
    return stepIndex + 1;
  }
  if (isContentStreamChunk(chunkType) && stepFirstChunks[stepIndex] == null) {
    stepFirstChunks[stepIndex] = now;
  }
  return stepIndex;
}

export function resolveStepFirstChunkMs(input: {
  index: number;
  snapshot: IterationSnapshot;
  stepFirstChunks: ReadonlyArray<number | null>;
  firstChunkAt: number | null;
  sessionStart: number;
}): number | null {
  const stepFirstAt = input.stepFirstChunks[input.index];
  if (stepFirstAt !== undefined) {
    if (stepFirstAt === null) return null;
    if (input.snapshot.startedAt !== undefined) {
      return Math.min(
        Math.max(0, input.snapshot.durationMs),
        Math.max(0, stepFirstAt - input.snapshot.startedAt),
      );
    }
    return Math.max(0, stepFirstAt - input.sessionStart);
  }
  return input.index === 0 && input.stepFirstChunks.length === 0 && input.firstChunkAt !== null
    ? Math.max(0, input.firstChunkAt - input.sessionStart)
    : null;
}

const generationTools = new Set(["generate_image", "generate_video"]);
const observationTools = new Set([
  "read_canvas",
  "inspect_image",
  "fs_list",
  "fs_read",
  "fs_grep",
  SEARCH_TOOLS_NAME,
]);

// Only this batch can be explained entirely by generation receipts. Reject an
// ambiguous or mixed mutation batch before Mastra runs any of its business tools.
export function canUseGenerationReceipts(calls: { toolCallId: string; toolName: string }[]) {
  return (
    calls.some((call) => generationTools.has(call.toolName)) &&
    calls.every(
      (call) =>
        call.toolCallId?.trim() &&
        (generationTools.has(call.toolName) || observationTools.has(call.toolName)),
    ) &&
    new Set(calls.map((call) => call.toolCallId)).size === calls.length
  );
}

// An output processor can reject narration while Mastra still dispatches the batch.
// Never replay it or publish the rejected text. Only acknowledge matching server receipts.
export function submittedGenerationNotice(
  calls: IterationSnapshot["toolCalls"],
  records: ToolRecord[],
  language: CopyLanguageHint,
) {
  if (
    !canUseGenerationReceipts(calls.map((call) => ({ toolCallId: call.id, toolName: call.name })))
  )
    return;
  const taskIds = new Set<string>();
  for (const call of calls) {
    const matches = records.filter(({ tool }) => tool.toolUseId === call.id);
    if (matches.length !== 1 || matches[0].tool.name !== call.name) return;
    const receipt = matches[0].status;
    if (receipt.toolCallId !== call.id || receipt.toolName !== call.name || receipt.duplicate)
      return;
    if (observationTools.has(call.name)) {
      // A completed observation can accompany submission, never substitute for it.
      if (receipt.status !== "success" || receipt.generationTask || receipt.taskId) return;
      continue;
    }
    const task = receipt.generationTask;
    if (
      !task?.taskId ||
      receipt.taskId !== task.taskId ||
      (receipt.status !== "pending" && receipt.status !== "success") ||
      task.operation ||
      call.name !== `generate_${task.mediaType}` ||
      !["queued", "running", "succeeded"].includes(task.status) ||
      taskIds.has(task.taskId)
    )
      return;
    taskIds.add(task.taskId);
  }
  return chineseCopyFor(language)
    ? "生成任务已提交，请在画布上查看进度。"
    : "Generation submitted. Check the canvas for progress.";
}

export function buildMastraFallbackMessage(
  toolRecords: ToolRecord[],
  userMessage: CopyLanguageHint,
  limitReason: "max_tokens" | "max_turns" | null,
) {
  if (limitReason === "max_tokens") {
    return chineseCopyFor(userMessage)
      ? "这次没有完成，模型输出达到上限。请重试。"
      : "This request did not complete because the model reached its output limit. Please try again.";
  }
  if (toolRecords.length === 0) return null;
  return buildToolOnlyFallbackMessage(
    toolRecords.map((record) => record.tool),
    userMessage,
    toolRecords.every((record) => record.status.status === "success"),
  );
}

/** The closing message of a run stopped by a paid tool call the balance cannot cover. */
export function buildInsufficientBalanceMessage(
  reason: AgentInsufficientBalance,
  userMessage: CopyLanguageHint,
) {
  const { requiredMicroUsd, balanceMicroUsd } = reason;
  const amounts = requiredMicroUsd !== undefined && balanceMicroUsd !== undefined;
  if (chineseCopyFor(userMessage)) {
    return amounts
      ? `余额不足，无法完成这次请求：需要 ${formatBalanceUsd(requiredMicroUsd)}，当前可用 ${formatBalanceUsd(balanceMicroUsd)}。充值后可继续。`
      : "余额不足，无法完成这次请求。充值后可继续。";
  }
  return amounts
    ? `Your balance isn't enough for this request: it needs ${formatBalanceUsd(requiredMicroUsd)} and ${formatBalanceUsd(balanceMicroUsd)} is available. Add balance to continue.`
    : "Your balance isn't enough for this request. Add balance to continue.";
}

type MastraStep = Awaited<ReturnType<Agent["generate"]>>["steps"][number];

export async function buildTurnResult(input: {
  identity: AgentModelIdentity;
  request: AgentModelSessionRequest;
  iteration: IterationSnapshot;
  step: MastraStep | undefined;
  toolRecords: ToolRecord[];
  firstChunkMs: number | null;
  processorCorrections?: string[];
}): Promise<TurnResult> {
  const textResult = await parseStepText(input.iteration.text);
  const callIds = new Set(input.iteration.toolCalls.map((tool) => tool.id));
  const records = input.toolRecords.filter((record) => callIds.has(record.tool.toolUseId));
  const totalMs = Math.max(0, input.iteration.durationMs);
  const rawToolMs = records.reduce(
    (sum, record) => sum + Math.max(0, record.status.durationMs ?? 0),
    0,
  );
  const toolMs = Math.min(totalMs, rawToolMs);
  const modelMs = Math.max(0, totalMs - toolMs);
  const rawClearanceWaitMs = records.reduce(
    (sum, record) => sum + Math.max(0, record.clearanceWaitMs ?? 0),
    0,
  );
  const clearanceWaitMs = Math.min(toolMs, rawClearanceWaitMs);
  const completion: AgentTurnCompletion = {
    finishReason: normalizeFinishReason(
      input.iteration.finishReason,
      input.iteration.toolCalls.length > 0,
    ),
    providerFinishReason: input.iteration.finishReason,
    toolCalls: input.iteration.toolCalls.map((tool) => ({
      toolCallId: tool.id,
      name: tool.name,
      input: tool.args,
    })),
    usage: withCallTime(normalizeUsage(input.step?.usage), input.iteration.completedAt),
    requestHash: hashRequest(input.step?.request?.body),
    timing: {
      firstChunkMs: input.firstChunkMs,
      totalMs: input.iteration.durationMs,
      modelMs,
      toolMs,
      clearanceWaitMs,
    },
  };
  const turnLogData: TurnResult["turnLogData"] = {
    model: input.identity.model,
    systemPromptChars: input.request.system.reduce((sum, block) => sum + block.text.length, 0),
    messageCount: input.request.initialMessages.length,
    toolCount: input.request.tools.length,
    rawText: input.iteration.text,
    stopReason: completion.finishReason,
    ttfcMs: completion.timing.firstChunkMs,
    totalMs: completion.timing.totalMs,
    hasMessageTag: textResult.hasMessageTag,
    toolUseBlocks: completion.toolCalls.map((tool) => ({
      name: tool.name,
      inputKeys: Object.keys(
        tool.input && typeof tool.input === "object" && !Array.isArray(tool.input)
          ? tool.input
          : {},
      ),
    })),
    toolStatuses: records.map((record) => ({
      name: record.status.toolName,
      status: record.status.status,
      taskId: record.status.taskId,
      hasGenerationTask: Boolean(record.status.generationTask),
      error: record.status.error,
    })),
    shouldContinue: false,
  };
  return {
    shouldContinue: false,
    abortedAfterDispatch: false,
    // Retain raw model text for diagnostics. Rejected prose and server render markers
    // must never be published as assistant text when the client replays step events.
    messageTexts:
      input.iteration.finishReason === "retry" ||
      input.iteration.finishReason === "tripwire" ||
      (input.request.deliverableLedger && isInventoryReply(input.iteration.text))
        ? []
        : textResult.messageTexts,
    toolResultTexts: records.map((record) => ({
      toolCallId: record.tool.toolUseId,
      text: record.resultText,
    })),
    rawText: input.iteration.text,
    toolUseBlocks: records.map((record) => record.tool),
    toolStatuses: records.map((record) => record.status),
    protocolViolation: null,
    // Output processors rejected this step. It is kept for observability, never billed.
    discarded:
      input.iteration.finishReason === "retry" || input.iteration.finishReason === "tripwire",
    processorCorrections: input.processorCorrections,
    completion,
    turnLogData,
    anomalies: buildTurnAnomalies({
      ...turnLogData,
      messageEnvelopeRequired: false,
      processorRetry: input.iteration.finishReason === "retry",
    }),
  };
}

export function buildIterationSnapshots(
  iterations: IterationSnapshot[],
  steps: MastraStep[],
): IterationSnapshot[] {
  if (iterations.length > 0) return iterations;
  return steps.map((step, index) => ({
    iteration: index + 1,
    text: step.text,
    toolCalls: [],
    toolResults: [],
    isFinal: index === steps.length - 1,
    finishReason: step.finishReason ?? "other",
    runId: "",
    agentId: "berryon-agent-v2",
    agentName: "Berryon Agent V2",
    messages: [],
    durationMs: 0,
  }));
}

export function toMastraMessages(
  messages: AgentModelSessionRequest["initialMessages"],
): ModelMessage[] {
  return messages.map((message) => {
    if (typeof message.content === "string")
      return { role: message.role, content: message.content };
    if (message.role === "assistant") {
      return {
        role: "assistant",
        content: message.content
          .filter((block) => block.type === "text")
          .map((block) => ({ type: "text" as const, text: block.text })),
      };
    }
    return {
      role: "user",
      content: message.content.map((block) =>
        block.type === "text"
          ? { type: "text" as const, text: block.text }
          : { type: "image" as const, image: new URL(block.url) },
      ),
    };
  });
}

export function normalizeFinishReason(
  finishReason: string | undefined,
  hasToolCalls: boolean,
): AgentModelFinishReason {
  if (hasToolCalls || finishReason === "tool-calls" || finishReason === "tool_calls") {
    return "tool_calls";
  }
  if (finishReason === "stop") return "stop";
  if (finishReason === "length" || finishReason === "max-tokens" || finishReason === "max_tokens") {
    return "max_tokens";
  }
  return "other";
}

export async function renderFinalText(text: string, boundary: AgentVisibleTextBoundary) {
  const events: Array<{ event: string; data: string }> = [];
  const writer = createServerClaimFilteringWriter({
    writeSSE: (event) => {
      events.push(event);
      return Promise.resolve();
    },
  });
  const parser = new AgentTextStreamParser(writer);
  const safeText = stripServerGenerationTaskClaims(
    boundary.verifiedCompletionText ?? text,
    boundary,
  );
  if (safeText) await parser.push(safeText);
  const result = await parser.finish();
  await writer.flush();
  return { events, result };
}

export async function streamFinalText(
  text: string,
  stream: SSEStream,
  boundary: AgentVisibleTextBoundary,
): Promise<AgentTextStreamResult> {
  const { events, result } = await renderFinalText(text, boundary);
  for (const event of events) await stream.writeSSE(event);
  return result;
}

export function buildAgentVisibleTextBoundary(
  canvasContext?: AgentContextInput,
  userMessage: CopyLanguageHint = "",
  toolRecords: ToolRecord[] = [],
): AgentVisibleTextBoundary {
  const canvasMutations = toolRecords.filter(
    ({ tool, status }) => status.mutatesCanvas === true && !flowCanvasTools.has(tool.name),
  );
  const verifiedCompletionText =
    canvasMutations.length > 0 && canvasMutations.every(({ status }) => status.status === "success")
      ? buildVerifiedCanvasCompletion(canvasMutations, canvasContext, userMessage)
      : undefined;
  return {
    internalShapeIds: canvasContext?.shapes.map((shape) => shape.id),
    verifiedCompletionText,
  };
}

function buildVerifiedCanvasCompletion(
  records: ToolRecord[],
  canvasContext: AgentContextInput | undefined,
  userMessage: CopyLanguageHint,
): string {
  if (records.length !== 1) {
    return buildToolOnlyFallbackMessage(
      records.map(({ tool }) => tool),
      userMessage,
      true,
    );
  }
  const tool = records[0].tool;
  const usesChinese = chineseCopyFor(userMessage);
  const shapeId = typeof tool.input.shapeId === "string" ? tool.input.shapeId : undefined;
  const shape = canvasContext?.shapes.find(
    (candidate) => candidate.id === shapeId || candidate.id === `shape:${shapeId}`,
  );

  if (tool.name === "update_script") {
    const content = typeof tool.input.content === "string" ? tool.input.content : undefined;
    if (tool.input.mode === "append" && content && content.trim().length <= 80) {
      return usesChinese
        ? `已在文字卡片末尾追加「${content.trim()}」，前面的内容保持不变。`
        : `Appended “${content.trim()}” to the text card; the existing content is unchanged.`;
    }
    const previous = readCanvasShapeText(shape);
    const change = content && previous ? findSingleTextChange(previous, content) : null;
    if (change?.kind === "append") {
      return usesChinese
        ? `已在文字卡片末尾追加「${change.text}」，前面的内容保持不变。`
        : `Appended “${change.text}” to the text card; the existing content is unchanged.`;
    }
    if (change?.kind === "replace") {
      return usesChinese
        ? `已将文字卡片中的「${change.before}」改为「${change.after}」，其余内容保持不变。`
        : `Changed “${change.before}” to “${change.after}” in the text card; the rest is unchanged.`;
    }
  }
  if (tool.name === "move_shape") {
    const target = shape?.type === "script" ? "文字卡片" : "指定元素";
    return usesChinese
      ? `已移动${target}；其尺寸和内容保持不变，其他图形未改动。`
      : `Moved the ${shape?.type === "script" ? "text card" : "specified element"}; its size and content, and all other shapes, are unchanged.`;
  }
  if (tool.name === "arrange_shapes") {
    return usesChinese
      ? "已整理指定画布元素；文字和图片内容保持不变。"
      : "Arranged the specified canvas elements; text and image content are unchanged.";
  }
  if (tool.name === "select_shape") {
    const shapeIds = Array.isArray(tool.input.shapeIds)
      ? tool.input.shapeIds.filter((id): id is string => typeof id === "string")
      : [];
    const selectedShapes = shapeIds.flatMap((id) => {
      const selected = canvasContext?.shapes.find(
        (candidate) => candidate.id === id || candidate.id === `shape:${id}`,
      );
      return selected ? [selected] : [];
    });
    if (selectedShapes.length === 1) {
      const target = describeSelectedShape(selectedShapes[0], usesChinese);
      return usesChinese
        ? `已仅选中${target}；画布内容未改动。`
        : `Selected only the ${target}; the canvas content is unchanged.`;
    }
    return usesChinese
      ? `已仅选中 ${selectedShapes.length || shapeIds.length} 个指定元素；画布内容未改动。`
      : `Selected only ${selectedShapes.length || shapeIds.length} specified elements; the canvas content is unchanged.`;
  }
  return buildToolOnlyFallbackMessage([tool], userMessage, true);
}

function describeSelectedShape(
  shape: AgentContextInput["shapes"][number],
  usesChinese: boolean,
): string {
  const label = [shape.props?.title, shape.props?.role, shape.props?.primaryArtifact].find(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );
  if (label) return label.trim().slice(0, 48);
  if (shape.type === "image") return usesChinese ? "指定图片" : "specified image";
  if (shape.type === "script") return usesChinese ? "文字卡片" : "text card";
  return usesChinese ? "指定元素" : "specified element";
}

function readCanvasShapeText(shape: AgentContextInput["shapes"][number] | undefined) {
  if (!shape?.props) return null;
  if (typeof shape.props.content === "string") return shape.props.content;
  return typeof shape.props.text === "string" ? shape.props.text : null;
}

function findSingleTextChange(before: string, after: string) {
  let prefix = 0;
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix])
    prefix++;
  let suffix = 0;
  while (
    suffix < before.length - prefix &&
    suffix < after.length - prefix &&
    before[before.length - suffix - 1] === after[after.length - suffix - 1]
  ) {
    suffix++;
  }
  const removed = before.slice(prefix, before.length - suffix);
  const added = after.slice(prefix, after.length - suffix);
  if (!removed && added && prefix === before.length && added.length <= 80) {
    return { kind: "append" as const, text: added.trim() };
  }
  if (removed && added && removed.length <= 80 && added.length <= 80) {
    return { kind: "replace" as const, before: removed, after: added };
  }
  return null;
}

export async function writeTextSegment(stream: SSEStream, text: string): Promise<void> {
  await stream.writeSSE({ event: "text_segment_start", data: "{}" });
  await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text }) });
  await stream.writeSSE({ event: "text_segment_end", data: "{}" });
}

async function parseStepText(text: string): Promise<AgentTextStreamResult> {
  const parser = new AgentTextStreamParser({ writeSSE: () => Promise.resolve() });
  if (text) await parser.push(text);
  return parser.finish();
}

function withCallTime(usage: AgentModelUsage | null, completedAt: number | undefined) {
  return usage && completedAt !== undefined
    ? { ...usage, calledAt: new Date(completedAt).toISOString() }
    : usage;
}

export function normalizeUsage(usage: StepUsageSource | undefined): AgentModelUsage | null {
  return readStepUsage(usage);
}

export function hashRequest(body: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(body ?? null))
    .digest("hex");
}
