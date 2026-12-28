import {
  type AgentContextInput,
  type AgentMessageBrandKitSegment,
  type AgentMessageSegment,
  type AgentRunTerminalStatus,
  agentRunDoneSchema,
} from "@repo/shared";
import type {
  AgentModelAdapter,
  AgentModelSessionRequest,
  AgentModelToolResult,
} from "../../lib/agent-model/types";
import { AgentRunUsageMeter } from "../../lib/agent-model/usage-meter";
import { appLogger } from "../../lib/logger";
import { createTurnLog, type TurnLog, writeSessionLog } from "./agent-logger";
import { failAgentRun, finalizeAgentRun } from "./agent-run-persistence";
import { persistAgentTurn, writeAgentEvent } from "./agent-runtime-persistence";
import type { AgentSteeringController } from "./agent-steering-controller";
import { buildAssistantActionSegments } from "./assistant-action-segments";
import { type CanvasActionAckResult, waitForCanvasActionAcks } from "./canvas-action-ack-wait";
import type { ContextBudgetTelemetry } from "./context-budget";
import { DocumentReviewReceipts } from "./definition-tool-guard";
import { refreshProgress } from "./deliverables/ledger";
import { renderInventory } from "./deliverables/progress";
import type { EmitActionContext, GenerationOverrides, ToolExecutionStatus } from "./emit-action";
import { verifyCopyWithAdapter } from "./generation-copy-verifier";
import { isGenerationPolicyBlock } from "./generation-policy";
import { ImageReferenceCorrectionError } from "./image-reference-recovery";
import { curateWithAdapter } from "./inspiration";
import { buildAgentRuntimeFailure, emptyResponseMessage } from "./mastra-runtime-error";
import { writeTextSegment } from "./mastra-runtime-result";
import { actionEvidence, ReviewToolHistory, reviewWithAdapter } from "./output-review";
import type { AgentReferenceCandidate } from "./prompt-messages";
import {
  buildAgentProtocolCorrectionText,
  getAgentProtocolCorrectionLimit,
  withResponseLanguage,
} from "./protocol-guard";
import { usesChineseCopy } from "./response-language";
import { applyPendingSteering, selectLatestCanvasContext } from "./runtime-steering";
import { failedSkillSubmission } from "./skill-runtime";
import {
  buildToolActionSignature,
  type SSEStream,
  streamAndEmitTurn,
  type TurnResult,
} from "./stream-turn";
import { buildToolResult } from "./tool-result";

const MAX_TURNS = 20;
const DEFAULT_RUNTIME_TIMEOUT_MS = 120_000;
const RUNTIME_TIMEOUT_REASON = "agent_runtime_timeout";
const runtimeLogger = appLogger.child({ component: "agent-runtime" });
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
  copySources?: string[];
  aiService: EmitActionContext["aiService"];
  generationOverrides?: GenerationOverrides;
  referenceCatalog?: AgentReferenceCandidate[];
  imagePins?: EmitActionContext["imagePins"];
  taskSummaries?: EmitActionContext["taskSummaries"];
  brandContext?: EmitActionContext["brandContext"];
  brandKitSnapshot?: AgentMessageBrandKitSegment;
  moodboardContext?: EmitActionContext["moodboardContext"];
  canvasShapeIds?: string[];
  canvasContext?: AgentContextInput;
  contextBudget?: ContextBudgetTelemetry;
  waitForCanvasActionAcknowledgements?: boolean;
  ensureGenerationClearance?: EmitActionContext["ensureGenerationClearance"];
  timeoutMs?: number;
  steering?: AgentSteeringController;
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
  copySources,
  aiService,
  generationOverrides,
  referenceCatalog,
  imagePins,
  taskSummaries,
  brandContext,
  brandKitSnapshot,
  moodboardContext,
  canvasShapeIds,
  canvasContext,
  contextBudget,
  waitForCanvasActionAcknowledgements = false,
  ensureGenerationClearance,
  timeoutMs = DEFAULT_RUNTIME_TIMEOUT_MS,
  steering,
}: RunAgentRuntimeParams): Promise<void> {
  const sessionId = projectId;
  const startedAt = new Date().toISOString();
  const sessionStart = performance.now();
  const logCtx = { sessionId, runId, projectId };
  const usageMeter = new AgentRunUsageMeter(runId);
  const turnLogs: TurnLog[] = [];
  const allMessageTexts: string[] = [];
  const assistantSegments: AgentMessageSegment[] = [];
  let sessionError: string | undefined;
  let finalRunStatus: AgentRunTerminalStatus = "completed";
  let limitReason: "max_tokens" | "max_turns" | null = null;
  let consecutiveProtocolCorrections = 0;
  const clientAbort = new AbortController();
  const runtimeTimeout = setTimeout(
    () => clientAbort.abort(RUNTIME_TIMEOUT_REASON),
    Math.max(1, timeoutMs),
  );
  runtimeTimeout.unref?.();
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
    await steering?.open();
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
      userMessage,
      responseLanguage: request.responseLanguage,
      trustedUserText: userMessage,
      copySources,
      curateImages: curateWithAdapter(usageMeter.adapter(adapter, "visual_research")),
      verifyCopy: verifyCopyWithAdapter(
        usageMeter.adapter(adapter, "copy_verifier"),
        clientAbort.signal,
      ),
      documentReceipts: new DocumentReviewReceipts(),
      reviewOutput: reviewWithAdapter(
        usageMeter.adapter(adapter, "output_review"),
        clientAbort.signal,
        request.initialMessages,
      ),
      selectedSkill: request.selectedSkill,
      toolResultTexts: [],
      abortSignal: clientAbort.signal,
      webSearchBudget: { attempts: 0 },
      webFetchBudget: { attempts: 0, urls: new Set() },
      generationOverrides,
      referenceCatalog,
      imagePins,
      taskSummaries,
      brandContext,
      moodboardContext,
      canvasShapeIds: canvasShapeIds ? new Set(canvasShapeIds) : undefined,
      canvasContext,
      ensureGenerationClearance,
    };

    let pendingToolResults: AgentModelToolResult[] | undefined;
    let pendingUserMessage: string | undefined;
    let requiredToolName = request.requiredToolName;
    let modelMessageCount = request.initialMessages.length;
    const allowedToolNames = new Set(request.tools.map((tool) => tool.name));
    const history = new ReviewToolHistory();
    const toolInputs = new Map<string, unknown>();
    const completedToolSignatures = new Set<string>();

    for (let turn = 0; turn < MAX_TURNS; turn++) {
      if (clientAbort.signal.aborted) {
        runtimeLogger.info({ ...logCtx, turn }, "client disconnected, stopping multi-turn loop");
        break;
      }

      const steeringMessages = await applyPendingSteering({
        controller: steering,
        request,
        ctx: emitCtx,
        stream,
        signal: clientAbort.signal,
        stepIndex: turn,
      });
      clientAbort.signal.throwIfAborted();
      modelMessageCount += steeringMessages.length;
      if (steeringMessages.length > 0) requiredToolName = request.requiredToolName;
      runtimeLogger.debug({ ...logCtx, turn }, "agent turn started");
      if (turn > 0) await refreshProgress(request, projectId, userId);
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
        userMessages: steeringMessages,
        allowLanguageCorrection:
          consecutiveProtocolCorrections <
          getAgentProtocolCorrectionLimit("RESPONSE_LANGUAGE_MISMATCH"),
        priorTools: history.scope,
        evidence: actionEvidence(assistantSegments, emitCtx.taskSummaries, toolInputs),
        deliverableLedger: request.deliverableLedger,
        fallbackLanguageText: userMessage,
        requiredToolName,
        priorToolSignatures: completedToolSignatures,
        abortSignal: clientAbort.signal,
      });
      for (const tool of turnResult.toolUseBlocks) history.record(tool.name, tool.input);
      turnLogs.push(createTurnLog(sessionId, turn, turnResult.turnLogData, turnResult.anomalies));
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
        if (turnResult.protocolViolation === "OUTPUT_REVIEW_UNAVAILABLE")
          throw new Error("Agent output review unavailable");
        if (
          consecutiveProtocolCorrections >=
          getAgentProtocolCorrectionLimit(turnResult.protocolViolation)
        ) {
          if (
            turnResult.protocolViolation === "UNGROUNDED_DELIVERABLE_CLAIM" &&
            request.deliverableLedger &&
            !requiredToolName
          ) {
            await refreshProgress(request, projectId, userId);
            const text = renderInventory(
              request.deliverableLedger,
              undefined,
              request.responseLanguage ?? userMessage,
            );
            await writeTextSegment(stream, text);
            allMessageTexts.push(text);
            assistantSegments.push({ type: "text", content: text });
            break;
          }
          throw new Error("Agent repeatedly returned an invalid action protocol");
        }
        consecutiveProtocolCorrections++;
        const correction = withResponseLanguage(
          buildAgentProtocolCorrectionText(
            turnResult.protocolViolation,
            requiredToolName,
            request.responseLanguage,
          ),
          request.responseLanguage,
        );
        runtimeLogger.warn({ ...logCtx, turn }, turnResult.protocolViolation);
        pendingToolResults = turnResult.toolUseBlocks.map((tool) => ({
          toolCallId: tool.toolUseId,
          content: correction,
          isError: true,
        }));
        pendingUserMessage = pendingToolResults.length === 0 ? correction : undefined;
        modelMessageCount += 2;
        continue;
      }
      consecutiveProtocolCorrections = 0;
      for (const tool of turnResult.toolUseBlocks) toolInputs.set(tool.toolUseId, tool.input);
      if (
        requiredToolName &&
        turnResult.toolUseBlocks.some((tool) => tool.name === requiredToolName)
      ) {
        requiredToolName = undefined;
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

      // Acknowledgement and steering can both continue the loop independently of shouldContinue.
      if (turnResult.toolStatuses.some(isGenerationPolicyBlock)) break;
      if (emitCtx.referenceRecovery?.exhausted) {
        throw new ImageReferenceCorrectionError(
          emitCtx.referenceRecovery.exhausted,
          usesChineseCopy({
            responseLanguage: emitCtx.responseLanguage,
            text: emitCtx.userMessage ?? userMessage,
          }),
          assistantSegments.some((segment) => segment.type === "generation_task"),
          emitCtx.referenceRecovery.guidance,
        );
      }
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
      if (
        isEmpty &&
        steering &&
        !clientAbort.signal.aborted &&
        turn < MAX_TURNS - 1 &&
        (await steering.closeOrDrain())
      ) {
        pendingToolResults = undefined;
        pendingUserMessage = undefined;
        continue;
      }
      if (isEmpty) {
        runtimeLogger.warn(
          { ...logCtx, turn },
          "agent turn returned empty response, emitting fallback",
        );
        const fallback = emptyResponseMessage(request.responseLanguage ?? userMessage);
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

      const dispatchedToolCallIds = turnResult.toolStatuses
        .filter((status) => status.status === "dispatched")
        .map((status) => status.toolCallId);
      if (waitForCanvasActionAcknowledgements && dispatchedToolCallIds.length > 0) {
        const acknowledgementStartedAt = performance.now();
        const acknowledgements = await waitForCanvasActionAcks({
          runId,
          projectId,
          userId,
          toolCallIds: dispatchedToolCallIds,
          signal: clientAbort.signal,
        });
        if (!acknowledgements) {
          runtimeLogger.warn(
            { ...logCtx, turn, waitMs: Math.round(performance.now() - acknowledgementStartedAt) },
            "canvas action acknowledgement timed out",
          );
          throw new Error("Canvas action acknowledgement timed out");
        }
        runtimeLogger.info(
          {
            ...logCtx,
            turn,
            waitMs: Math.round(performance.now() - acknowledgementStartedAt),
            statuses: dispatchedToolCallIds.map(
              (toolCallId) => acknowledgements.get(toolCallId)?.status,
            ),
          },
          "canvas actions acknowledged",
        );
        for (const segment of assistantSegments) {
          if (segment.type !== "action" || !segment.action.toolCallId) continue;
          const ack = acknowledgements.get(segment.action.toolCallId);
          if (ack) segment.action.status = ack.status;
        }
        for (const acknowledgement of acknowledgements.values()) {
          if (acknowledgement.status === "success" && acknowledgement.canvasContext) {
            emitCtx.canvasContext = selectLatestCanvasContext(
              emitCtx.canvasContext,
              acknowledgement.canvasContext,
            );
            emitCtx.canvasShapeIds = new Set(emitCtx.canvasContext.shapes.map((shape) => shape.id));
          }
        }
        rememberCompletedToolSignatures(
          completedToolSignatures,
          turnResult,
          (status) => acknowledgements.get(status.toolCallId)?.status === "success",
        );
        pendingToolResults = buildModelToolResults(turnResult, acknowledgements);
        pendingUserMessage = undefined;
        modelMessageCount += 2;
        continue;
      }

      rememberCompletedToolSignatures(
        completedToolSignatures,
        turnResult,
        (status) =>
          status.status === "pending" ||
          status.status === "success" ||
          (!waitForCanvasActionAcknowledgements && status.status === "dispatched"),
      );

      if (!turnResult.shouldContinue) {
        const toolStopped =
          turnResult.abortedAfterDispatch ||
          turnResult.toolStatuses.some(
            (status) =>
              status.status === "pending" ||
              status.status === "dispatched" ||
              status.errorCode === "INSUFFICIENT_BALANCE",
          );
        if (
          clientAbort.signal.aborted ||
          toolStopped ||
          turn === MAX_TURNS - 1 ||
          !steering ||
          !(await steering.closeOrDrain())
        )
          break;
        pendingToolResults = undefined;
        pendingUserMessage = undefined;
        continue;
      }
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

    if (
      steering &&
      !clientAbort.signal.aborted &&
      finalRunStatus === "completed" &&
      turnLogs.length >= MAX_TURNS &&
      (await steering.takePending()).length > 0
    ) {
      finalRunStatus = "limit_reached";
      limitReason = "max_turns";
      await writeAgentEvent(runId, projectId, userId, "error", {
        code: "AGENT_MAX_TURNS",
        message: `Agent stopped after reaching the ${MAX_TURNS}-turn limit.`,
        retryable: true,
      });
    }
    await steering?.close();
    if (
      finalRunStatus === "completed" &&
      failedSkillSubmission(emitCtx.selectedSkill, assistantSegments)
    )
      finalRunStatus = "failed";
    const finalization = await finalizeAgentRun({
      runId,
      projectId,
      userId,
      status: clientAbort.signal.aborted ? "cancelled" : finalRunStatus,
      assistantSegments: brandKitSnapshot
        ? [...assistantSegments, brandKitSnapshot]
        : assistantSegments,
    });
    if (finalization.status !== "finalized") {
      runtimeLogger.info(logCtx, "agent run no longer active at finalization");
      return;
    }

    try {
      await stream.writeSSE({
        event: "done",
        data: JSON.stringify({
          ...agentRunDoneSchema.parse({
            runId,
            status: clientAbort.signal.aborted ? "cancelled" : finalRunStatus,
          }),
          limitReason,
        }),
      });
    } catch (err) {
      runtimeLogger.warn({ err, ...logCtx }, "terminal SSE failed after run finalization");
    }
  } catch (err) {
    await steering?.close();
    const timedOut = clientAbort.signal.reason === RUNTIME_TIMEOUT_REASON;
    if (clientAbort.signal.aborted && !timedOut) {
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
    let message = "Unknown error";
    if (timedOut) message = `Agent request timed out after ${timeoutMs}ms`;
    else if (err instanceof Error) message = err.message;
    const referenceError =
      !timedOut && err instanceof ImageReferenceCorrectionError
        ? { code: err.code, retryable: err.retryable }
        : undefined;
    const language = request.responseLanguage ?? userMessage;
    const localized = !referenceError
      ? buildAgentRuntimeFailure({
          error: err,
          timedOut,
          timeoutMs,
          userMessage: language,
          submittedGenerationTask: assistantSegments.some(
            (segment) => segment.type === "generation_task",
          ),
        }).userMessage
      : undefined;
    const failure = await failAgentRun({
      runId,
      projectId,
      userId,
      message,
      ...referenceError,
      assistantSegments: [
        ...assistantSegments,
        referenceError
          ? { type: "error", message, ...referenceError }
          : { type: "text", content: localized ?? `Error: ${message}` },
        ...(brandKitSnapshot ? [brandKitSnapshot] : []),
      ],
    });
    if (failure.status !== "failed") {
      runtimeLogger.info(logCtx, "agent run deleted while persisting runtime state");
      return;
    }

    sessionError = message;
    runtimeLogger.error({ err, ...logCtx }, "agent stream error");
    await stream.writeSSE({
      event: "error",
      data: JSON.stringify({ message: localized ?? message, ...referenceError }),
    });
  } finally {
    clearTimeout(runtimeTimeout);
    await steering?.close();
    const totalDurationMs = performance.now() - sessionStart;
    let status: AgentRunTerminalStatus;
    if (clientAbort.signal.reason === RUNTIME_TIMEOUT_REASON) {
      status = "failed";
    } else if (clientAbort.signal.aborted) {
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

function rememberCompletedToolSignatures(
  signatures: Set<string>,
  turnResult: TurnResult,
  shouldRemember: (status: ToolExecutionStatus) => boolean,
) {
  const statusByCallId = new Map(
    turnResult.toolStatuses.map((status) => [status.toolCallId, status] as const),
  );
  for (const tool of turnResult.toolUseBlocks) {
    const status = statusByCallId.get(tool.toolUseId);
    if (status && !status.duplicate && shouldRemember(status)) {
      signatures.add(buildToolActionSignature(tool));
    }
  }
}

function buildModelToolResults(
  turnResult: TurnResult,
  acknowledgements?: ReadonlyMap<string, CanvasActionAckResult>,
): AgentModelToolResult[] {
  const statusByToolCallId = new Map(
    turnResult.toolStatuses.map((status) => [status.toolCallId, status] as const),
  );
  return turnResult.toolUseBlocks.map((tool) => {
    const acknowledgement = acknowledgements?.get(tool.toolUseId);
    if (acknowledgement) {
      const isError = acknowledgement.status === "error";
      return {
        toolCallId: tool.toolUseId,
        content: isError
          ? `[${tool.name}] Error: ${acknowledgement.error || "Canvas action failed"}`
          : `[${tool.name}] Canvas action succeeded`,
        isError,
      };
    }
    return {
      toolCallId: tool.toolUseId,
      content: buildToolResult(tool, turnResult.toolResultTexts),
      isError: statusByToolCallId.get(tool.toolUseId)?.status === "error",
    };
  });
}
