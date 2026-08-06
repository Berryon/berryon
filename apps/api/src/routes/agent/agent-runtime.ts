import type {
  AgentMessageBrandKitSegment,
  AgentMessageSegment,
  AgentRunStatus,
  AgentRunTerminalStatus,
} from "@repo/shared";
import type {
  AgentModelAdapter,
  AgentModelSessionRequest,
  AgentModelToolResult,
} from "../../lib/agent-model/types";
import { appLogger } from "../../lib/logger";
import { type TurnLog, createTurnLog, writeSessionLog } from "./agent-logger";
import { failAgentRun, finalizeAgentRun } from "./agent-run-persistence";
import { persistAgentTurn, writeAgentEvent } from "./agent-runtime-persistence";
import type { ContextBudgetTelemetry } from "./context-budget";
import type { EmitActionContext, GenerationOverrides, ToolExecutionStatus } from "./emit-action";
import {
  buildAgentProtocolCorrectionText,
  detectGenerationIntent,
  pickGenerationToolName,
} from "./protocol-guard";
import { type SSEStream, type TurnResult, streamAndEmitTurn } from "./stream-turn";
import { buildToolResult } from "./tool-result";
const MAX_TURNS = 20;
const runtimeLogger = appLogger.child({ component: "agent-runtime" });
const TOOL_ACTION_LABELS: Record<string, string> = {
  arrange_shapes: "排列元素",
  create_character: "创建角色",
  create_script: "创建脚本",
  delete_shape: "删除元素",
  generate_image: "生成图片",
  generate_video: "生成视频",
  move_shape: "移动元素",
  select_shape: "选中元素",
  update_script: "更新脚本",
};
type AgentRuntimeStream = SSEStream & { onAbort: (callback: () => void) => void };
interface RunAgentRuntimeParams {
  stream: AgentRuntimeStream;
  adapter: AgentModelAdapter;
  request: AgentModelSessionRequest;
  runId: string;
  userMessageId?: string;
  projectId: string;
  userId: string;
  userMessage: string;
  aiService: EmitActionContext["aiService"];
  generationOverrides?: GenerationOverrides;
  referenceImages?: string[];
  brandContext?: EmitActionContext["brandContext"];
  brandKitSnapshot?: AgentMessageBrandKitSegment;
  moodboardContext?: EmitActionContext["moodboardContext"];
  contextBudget?: ContextBudgetTelemetry;
}

export async function runAgentRuntime({
  stream,
  adapter,
  request,
  runId,
  userMessageId,
  projectId,
  userId,
  userMessage,
  aiService,
  generationOverrides,
  referenceImages,
  brandContext,
  brandKitSnapshot,
  moodboardContext,
  contextBudget,
}: RunAgentRuntimeParams): Promise<void> {
  const sessionId = projectId;
  const startedAt = new Date().toISOString();
  const sessionStart = performance.now();
  const logCtx = { sessionId, runId, projectId };
  const turnLogs: TurnLog[] = [];
  const allMessageTexts: string[] = [];
  const assistantSegments: AgentMessageSegment[] = [];
  let sessionError: string | undefined;
  let finalRunStatus: Extract<
    AgentRunStatus,
    "completed" | "limit_reached" | "waiting_for_confirmation"
  > = "completed";
  let limitReason: "max_tokens" | "max_turns" | null = null;
  let protocolRetryUsed = false;
  const clientAbort = new AbortController();
  const systemPromptChars = request.system.reduce((total, block) => total + block.text.length, 0);
  stream.onAbort(() => {
    runtimeLogger.info(logCtx, "sse stream aborted by client");
    clientAbort.abort();
  });

  try {
    if (brandKitSnapshot) {
      await stream.writeSSE({
        event: "brand_context",
        data: JSON.stringify(brandKitSnapshot),
      });
    }

    await stream.writeSSE({
      event: "run_started",
      data: JSON.stringify({
        runId,
        model: adapter.identity.model,
        preflightMs: contextBudget?.preflightMs ?? null,
      }),
    });

    const modelSession = adapter.createSession(request);
    const emitCtx: EmitActionContext = {
      aiService,
      runId,
      userId,
      projectId,
      toolResultTexts: [],
      generationOverrides,
      referenceImages,
      brandContext,
      moodboardContext,
    };

    let pendingToolResults: AgentModelToolResult[] | undefined;
    let pendingUserMessage: string | undefined;
    let modelMessageCount = request.initialMessages.length;
    const allowedToolNames = new Set(request.tools.map((tool) => tool.name));
    const forcedGenerationTool = detectGenerationIntent(userMessage)
      ? pickGenerationToolName(userMessage)
      : null;
    const forcedToolAvailable =
      forcedGenerationTool !== null && allowedToolNames.has(forcedGenerationTool);

    for (let turn = 0; turn < MAX_TURNS; turn++) {
      if (clientAbort.signal.aborted) {
        runtimeLogger.info({ ...logCtx, turn }, "client disconnected, stopping multi-turn loop");
        break;
      }

      runtimeLogger.debug({ ...logCtx, turn }, "agent turn started");
      const turnResult = await streamAndEmitTurn({
        session: modelSession,
        identity: adapter.identity,
        stream,
        ctx: emitCtx,
        telemetry: {
          systemPromptChars,
          messageCount: modelMessageCount,
          toolCount: request.tools.length,
        },
        allowedToolNames,
        toolResults: pendingToolResults,
        userMessage: pendingUserMessage,
        intentUserMessage: turn === 0 ? userMessage : undefined,
        toolChoiceOverride: forcedToolAvailable ? forcedGenerationTool : undefined,
        abortSignal: clientAbort.signal,
      });
      turnLogs.push(createTurnLog(sessionId, turn, turnResult.turnLogData));
      if (turnResult.anomalies.length > 0) {
        runtimeLogger.warn(
          { ...logCtx, turn, anomalies: turnResult.anomalies },
          "agent turn anomalies detected",
        );
      }

      await persistAgentTurn({
        runId,
        turnIndex: turn,
        projectId,
        userId,
        identity: adapter.identity,
        turnResult,
        contextBudget,
      });

      if (turnResult.protocolViolation) {
        if (protocolRetryUsed) throw new Error("Agent returned an invalid action protocol twice");
        protocolRetryUsed = true;
        const correction = buildAgentProtocolCorrectionText(turnResult.protocolViolation);
        runtimeLogger.warn({ ...logCtx, turn }, turnResult.protocolViolation);
        pendingToolResults = turnResult.toolUseBlocks.map((tool) => ({
          toolCallId: tool.toolUseId,
          content: correction,
          isError: true,
        }));
        pendingUserMessage = pendingToolResults.length === 0 ? correction : undefined;
        // Keep forcing the generation tool on the correction retry so the model
        // cannot weasel out of an explicit generation request a second time.
        modelMessageCount += 2;
        continue;
      }

      allMessageTexts.push(...turnResult.messageTexts);
      assistantSegments.push(
        ...turnResult.messageTexts.map(
          (text): AgentMessageSegment => ({ type: "text", content: text }),
        ),
        ...turnResult.toolStatuses
          .filter((status) => status.generationTask)
          .map(
            (status): AgentMessageSegment => ({
              type: "generation_task",
              ...status.generationTask!,
            }),
          ),
        ...buildAssistantActionSegments(turnResult.toolStatuses),
      );

      if (turnResult.completion.finishReason === "max_tokens") {
        finalRunStatus = "limit_reached";
        limitReason = "max_tokens";
        await writeAgentEvent(runId, projectId, userId, "error", {
          code: "AGENT_MAX_TOKENS",
          message: "Agent stopped because the model output token limit was reached.",
          retryable: true,
        });
        break;
      }

      const isEmpty =
        turnResult.messageTexts.length === 0 &&
        turnResult.toolUseBlocks.length === 0 &&
        !turnResult.rawText.trim();
      if (isEmpty) {
        runtimeLogger.warn(
          { ...logCtx, turn },
          "agent turn returned empty response, emitting fallback",
        );
        const fallback = "Sorry, I didn't generate a response. Please try again.";
        await stream.writeSSE({ event: "text_segment_start", data: JSON.stringify({}) });
        await stream.writeSSE({
          event: "message_delta",
          data: JSON.stringify({ text: fallback }),
        });
        await stream.writeSSE({ event: "text_segment_end", data: JSON.stringify({}) });
        allMessageTexts.push(fallback);
        assistantSegments.push({ type: "text", content: fallback });
        await writeAgentEvent(runId, projectId, userId, "text_segment", {
          role: "assistant",
          text: fallback,
        });
        break;
      }

      runtimeLogger.debug(
        {
          ...logCtx,
          turn,
          shouldContinue: turnResult.shouldContinue,
          toolNames: turnResult.toolUseBlocks.map((tool) => tool.name),
          messageTextCount: turnResult.messageTexts.length,
        },
        "agent turn completed",
      );

      if (turnResult.confirmationRequests.length > 0) {
        finalRunStatus = "waiting_for_confirmation";
        break;
      }

      if (!turnResult.shouldContinue) break;
      if (turn === MAX_TURNS - 1) {
        finalRunStatus = "limit_reached";
        limitReason = "max_turns";
        await writeAgentEvent(runId, projectId, userId, "error", {
          code: "AGENT_MAX_TURNS",
          message: `Agent stopped after reaching the ${MAX_TURNS}-turn limit.`,
          retryable: true,
        });
        break;
      }
      pendingToolResults = buildModelToolResults(turnResult);
      pendingUserMessage = undefined;
      modelMessageCount += 2;
    }

    const finalization = await finalizeAgentRun({
      runId,
      projectId,
      userId,
      status: clientAbort.signal.aborted ? "cancelled" : finalRunStatus,
      assistantSegments: brandKitSnapshot
        ? [...assistantSegments, brandKitSnapshot]
        : assistantSegments,
    });
    if (finalization.status === "deleted") {
      runtimeLogger.info(logCtx, "agent run deleted before finalization");
      return;
    }

    try {
      await stream.writeSSE({
        event: "done",
        data: JSON.stringify({ status: finalRunStatus, limitReason }),
      });
    } catch (err) {
      runtimeLogger.warn({ err, ...logCtx }, "terminal SSE failed after run finalization");
    }
  } catch (err) {
    if (clientAbort.signal.aborted) {
      await finalizeAgentRun({
        runId,
        projectId,
        userId,
        status: "cancelled",
        assistantSegments: brandKitSnapshot
          ? [...assistantSegments, brandKitSnapshot]
          : assistantSegments,
      });
      return;
    }
    const message = err instanceof Error ? err.message : "Unknown error";
    const failure = await failAgentRun({ runId, projectId, userId, message });
    if (failure.status === "deleted") {
      runtimeLogger.info(logCtx, "agent run deleted while persisting runtime state");
      return;
    }

    sessionError = message;
    runtimeLogger.error({ err, ...logCtx }, "agent stream error");
    await stream.writeSSE({ event: "error", data: JSON.stringify({ message }) });
  } finally {
    const totalDurationMs = performance.now() - sessionStart;
    let status: AgentRunTerminalStatus;
    if (clientAbort.signal.aborted) {
      status = "cancelled";
    } else if (sessionError) {
      status = "failed";
    } else {
      status = finalRunStatus;
    }
    runtimeLogger.info(
      {
        ...logCtx,
        finalRunStatus: status,
        totalTurns: turnLogs.length,
        totalDurationMs: Math.round(totalDurationMs),
        error: sessionError,
      },
      "agent runtime session finished",
    );
    writeSessionLog({
      sessionId,
      runId,
      userMessageId,
      projectId,
      userId,
      startedAt,
      finishedAt: new Date().toISOString(),
      userMessage,
      model: adapter.identity.model,
      status,
      totalTurns: turnLogs.length,
      totalDurationMs,
      finalMessageTexts: allMessageTexts,
      turns: turnLogs,
      error: sessionError,
    });
  }
}

function buildModelToolResults(turnResult: TurnResult): AgentModelToolResult[] {
  const statusByToolCallId = new Map(
    turnResult.toolStatuses.map((status) => [status.toolCallId, status] as const),
  );
  return turnResult.toolUseBlocks.map((tool) => ({
    toolCallId: tool.toolUseId,
    content: buildToolResult(tool, turnResult.toolResultTexts),
    isError: statusByToolCallId.get(tool.toolUseId)?.status === "error",
  }));
}

function buildAssistantActionSegments(statuses: ToolExecutionStatus[]): AgentMessageSegment[] {
  return statuses
    .filter((status) => status.status === "error")
    .map((status): AgentMessageSegment => {
      const action = {
        type: status.toolName,
        label: TOOL_ACTION_LABELS[status.toolName] ?? status.toolName,
        status: "error" as const,
        error: status.error,
        errorCode: status.errorCode,
        errorDetails: status.errorDetails,
        taskId: status.taskId,
      };
      return { type: "action", action };
    });
}
