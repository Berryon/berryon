import { Agent } from "@mastra/core/agent";
import type { AgentMessageSegment, AgentRunStatus, AgentRunTerminalStatus } from "@repo/shared";
import { appLogger } from "../../lib/logger";
import { type TurnLog, createTurnLog, writeSessionLog } from "./agent-logger";
import { failAgentRun, finalizeAgentRun } from "./agent-run-persistence";
import { persistAgentTurn, writeAgentEvent } from "./agent-runtime-persistence";
import { buildAssistantActionSegments } from "./assistant-action-segments";
import { waitForCanvasActionAcks } from "./canvas-action-ack-wait";
import { CANVAS_READ_TOOL_NAME, buildCanvasImageObservationMessage } from "./canvas-harness";
import type { EmitActionContext } from "./emit-action";
import { createCanvasDispatchPersistence } from "./mastra-canvas-dispatch-persistence";
import { deepSeekStep, hasImageInput } from "./mastra-model";
import { buildAgentRuntimeFailure } from "./mastra-runtime-error";
import { MAX_MASTRA_STEPS, recoverMastraRuntimeOutput } from "./mastra-runtime-recovery";
import {
  type IterationSnapshot,
  type ToolRecord,
  buildAgentVisibleTextBoundary,
  buildIterationSnapshots,
  buildMastraFallbackMessage,
  buildTurnResult,
  normalizeFinishReason,
  streamFinalText,
  toMastraMessages,
  writeTextSegment,
} from "./mastra-runtime-result";
import type { RunMastraAgentRuntimeParams } from "./mastra-runtime-types";
import { buildMastraTools } from "./mastra-tools";
import {
  MAX_AGENT_PROTOCOL_CORRECTIONS,
  buildMastraProtocolProcessor,
  detectMastraProtocolViolation,
  extractCommittedConstraintAnchors,
  extractCommittedIdentityAnchors,
} from "./protocol-guard";
import { inferUpdateScriptMode } from "./required-tool-intent";
const NATIVE_TOOL_INSTRUCTION = "Use native tools; never output tool-call XML or protocol tags.";
const runtimeLogger = appLogger.child({ component: "mastra-agent-runtime" });
export async function runMastraAgentRuntime({
  stream,
  model,
  identity,
  request,
  runId,
  userMessageId,
  projectId,
  userId,
  userMessage,
  trustedUserText = userMessage,
  aiService,
  generationOverrides,
  referenceImages,
  brandContext,
  brandKitSnapshot,
  moodboardContext,
  canvasShapeIds,
  canvasContext,
  taskSummaries,
  enableCanvasHarness = false,
  guardrailResponseText,
  contextBudget,
  waitForCanvasActionAcknowledgements = false,
  timeoutMs = 120_000,
}: RunMastraAgentRuntimeParams): Promise<void> {
  const startedAt = new Date().toISOString();
  const sessionStart = performance.now();
  const logCtx = { sessionId: projectId, runId, projectId, engine: "mastra" };
  const turnLogs: TurnLog[] = [];
  const assistantSegments: AgentMessageSegment[] = [];
  const allMessageTexts: string[] = [];
  const toolRecords: ToolRecord[] = [];
  const iterations: IterationSnapshot[] = [];
  const protocolViolations: string[] = [];
  let stopAfterIteration = false;
  let previousIterationAt = performance.now();
  let firstChunkAt: number | null = null;
  let finalRunStatus: Extract<AgentRunStatus, "completed" | "limit_reached"> = "completed";
  let limitReason: "max_tokens" | "max_turns" | null = null;
  let sessionError: string | undefined;
  let requiredToolName = request.requiredToolName;
  let pendingCanvasImages: Array<{ shapeId: string; url: URL }> = [];
  const clearRequiredTool = (toolName: string) => {
    if (requiredToolName === toolName) requiredToolName = undefined;
  };
  const hasSuccessfulToolResult = () => toolRecords.some((x) => x.status.status === "success");
  const modelSettings = {
    maxOutputTokens: request.maxOutputTokens,
    ...deepSeekStep(identity, request.requiredToolName, hasImageInput(request.initialMessages)),
  };
  let requiredObservationToolName =
    enableCanvasHarness &&
    requiredToolName === "arrange_shapes" &&
    request.tools.some((tool) => tool.name === CANVAS_READ_TOOL_NAME) &&
    canvasContext?.shapes.length
      ? CANVAS_READ_TOOL_NAME
      : undefined;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort("agent_v2_runtime_timeout"), Math.max(1, timeoutMs));
  timer.unref?.();
  stream.onAbort(() => abort.abort());
  const canvasDispatch = createCanvasDispatchPersistence(
    { runId, projectId, userId, identity, request },
    { iterations, toolRecords },
  );
  const emitCtx: EmitActionContext = {
    aiService,
    runId,
    userId,
    projectId,
    userMessage,
    toolResultTexts: [],
    generationOverrides,
    referenceImages,
    brandContext,
    moodboardContext,
    updateScriptMode: inferUpdateScriptMode(userMessage),
    canvasShapeIds: canvasShapeIds ? new Set(canvasShapeIds) : undefined,
    canvasContext,
    taskSummaries,
    enableCanvasHarness,
    trustedUserText,
    clearRequiredTool,
    beforeCanvasActionDispatch: canvasDispatch.beforeDispatch,
    exclusiveToolName: request.exclusiveToolName,
  };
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
        engine: "mastra",
        model: identity.model,
        preflightMs: contextBudget?.preflightMs ?? null,
      }),
    });
    if (guardrailResponseText) {
      await writeTextSegment(stream, guardrailResponseText);
      allMessageTexts.push(guardrailResponseText);
      assistantSegments.push({ type: "text", content: guardrailResponseText });
      const finalization = await finalizeAgentRun({
        runId,
        projectId,
        userId,
        status: "completed",
        assistantSegments: brandKitSnapshot
          ? [...assistantSegments, brandKitSnapshot]
          : assistantSegments,
      });
      if (finalization.status === "deleted") return;
      await stream.writeSSE({
        event: "done",
        data: JSON.stringify({ status: "completed", limitReason: null }),
      });
      return;
    }
    const tools = buildMastraTools({
      request,
      emitCtx,
      stream,
      toolRecords,
      stop: () => {
        stopAfterIteration = true;
      },
      clearRequiredTool,
      clearRequiredObservationTool: (toolName) => {
        if (requiredObservationToolName !== toolName) return;
        requiredObservationToolName = undefined;
      },
      confirmCanvasAction: waitForCanvasActionAcknowledgements
        ? async (toolCallId) => {
            const acknowledgements = await waitForCanvasActionAcks({
              runId,
              projectId,
              userId,
              toolCallIds: [toolCallId],
              signal: abort.signal,
            });
            return acknowledgements?.get(toolCallId) ?? null;
          }
        : undefined,
      observeCanvasImages: (images) => {
        pendingCanvasImages = images;
      },
    });
    const protocolProcessorInput = {
      getRequiredToolName: () => requiredToolName,
      getCommittedIdentityAnchors: () => extractCommittedIdentityAnchors(emitCtx.canvasContext),
      getCommittedConstraintAnchors: () => extractCommittedConstraintAnchors(emitCtx.canvasContext),
      hasSuccessfulToolResult,
      clearRequiredTool,
      preparatoryToolNames: new Set([CANVAS_READ_TOOL_NAME]),
      trustedUserText,
      violations: protocolViolations,
    };
    const agent = new Agent({
      id: "berryon-agent-v2",
      name: "Berryon Agent V2",
      instructions: [...request.system.map((block) => block.text), NATIVE_TOOL_INSTRUCTION].join(
        "\n\n",
      ),
      model,
      tools,
      outputProcessors: [buildMastraProtocolProcessor(protocolProcessorInput)],
      maxProcessorRetries: MAX_AGENT_PROTOCOL_CORRECTIONS,
    });
    const output = await agent.stream(toMastraMessages(request.initialMessages), {
      runId,
      maxSteps: MAX_MASTRA_STEPS,
      stopWhen: () => stopAfterIteration,
      abortSignal: abort.signal,
      toolCallConcurrency: 1,
      modelSettings,
      prepareStep: ({ messages }) => {
        const canvasImages = pendingCanvasImages;
        pendingCanvasImages = [];
        const canvasObservation = {
          ...(canvasImages.length > 0
            ? {
                messages: [
                  ...messages,
                  buildCanvasImageObservationMessage(runId, toolRecords.length, canvasImages),
                ],
              }
            : {}),
          modelSettings: {
            ...modelSettings,
            ...deepSeekStep(
              identity,
              requiredObservationToolName ?? requiredToolName,
              canvasImages.length > 0 || hasImageInput(request.initialMessages),
            ),
          },
        };
        if (requiredObservationToolName) {
          return {
            ...canvasObservation,
            activeTools: [requiredObservationToolName],
            toolChoice: { type: "tool", toolName: requiredObservationToolName },
          };
        }
        if (!requiredToolName) return canvasObservation;
        return {
          ...canvasObservation,
          activeTools: [requiredToolName],
          toolChoice: { type: "tool", toolName: requiredToolName },
        };
      },
      onIterationComplete: (iteration) => {
        const now = performance.now();
        iterations.push({ ...iteration, durationMs: now - previousIterationAt });
        previousIterationAt = now;
        if (stopAfterIteration) return { continue: false };
      },
    });
    for await (const _chunk of output.fullStream) {
      if (firstChunkAt === null) firstChunkAt = performance.now();
    }
    let fullOutput = await output.getFullOutput();
    let stepResults = fullOutput.steps;
    let finalText = iterations.at(-1)?.text || fullOutput.text;
    let finalViolation = detectMastraProtocolViolation({
      rawText: finalText,
      stopReason: fullOutput.finishReason ?? "other",
      toolNames: iterations.at(-1)?.toolCalls.map((tool) => tool.name) ?? [],
      requiredToolName,
      hasSuccessfulToolResult: hasSuccessfulToolResult(),
    });
    const recovery = await recoverMastraRuntimeOutput({
      model,
      identity,
      request,
      runId,
      signal: abort.signal,
      tools,
      toolRecords,
      iterations,
      fullOutput,
      stepResults,
      finalText,
      finalViolation,
      requiredToolName,
      hasSuccessfulToolResult,
      protocolProcessorInput,
      stopAfterIteration: () => stopAfterIteration,
      firstChunkAt,
      previousIterationAt,
    });
    if (recovery.emptyResponseRetried) {
      runtimeLogger.warn(logCtx, "Retried empty max-token Agent V2 response");
    }
    ({ fullOutput, stepResults, finalText, finalViolation, firstChunkAt, previousIterationAt } =
      recovery);
    if (finalViolation) {
      throw new Error(`Agent V2 protocol violation after retries: ${finalViolation}`);
    }
    if (requiredToolName) {
      throw new Error(
        `Agent V2 protocol violation after retries: required tool ${requiredToolName} did not succeed`,
      );
    }
    const finalFinishReason = normalizeFinishReason(
      fullOutput.finishReason,
      (iterations.at(-1)?.toolCalls.length ?? 0) > 0,
    );
    if (finalFinishReason === "max_tokens") {
      finalRunStatus = "limit_reached";
      limitReason = "max_tokens";
    }
    const textResult = await streamFinalText(
      finalText,
      stream,
      buildAgentVisibleTextBoundary(emitCtx.canvasContext, userMessage, toolRecords),
    );
    allMessageTexts.push(...textResult.messageTexts);
    if (textResult.messageTexts.length === 0 && !abort.signal.aborted) {
      const fallback = buildMastraFallbackMessage(toolRecords, userMessage, limitReason);
      if (fallback) {
        await writeTextSegment(stream, fallback);
        await writeAgentEvent(runId, projectId, userId, "text_segment", {
          role: "assistant",
          text: fallback,
        });
        textResult.messageTexts.push(fallback);
        allMessageTexts.push(fallback);
      }
    }
    assistantSegments.push(
      ...textResult.messageTexts.map(
        (text): AgentMessageSegment => ({ type: "text", content: text }),
      ),
      ...toolRecords
        .map((record) => record.status)
        .filter((status) => status.generationTask)
        .map(
          (status): AgentMessageSegment => ({
            type: "generation_task",
            ...status.generationTask!,
          }),
        ),
      ...buildAssistantActionSegments(toolRecords.map((record) => record.status)),
    );
    const snapshots = buildIterationSnapshots(iterations, stepResults);
    for (let index = 0; index < snapshots.length; index++) {
      const turnResult = await buildTurnResult({
        identity,
        request,
        iteration: snapshots[index],
        step: stepResults[index],
        toolRecords,
        firstChunkMs: index === 0 && firstChunkAt !== null ? firstChunkAt - sessionStart : null,
        processorCorrections: index === snapshots.length - 1 ? protocolViolations : undefined,
      });
      turnLogs.push(createTurnLog(projectId, index, turnResult.turnLogData, turnResult.anomalies));
      await persistAgentTurn({
        runId,
        turnIndex: index,
        projectId,
        userId,
        identity,
        turnResult,
        contextBudget,
        skipEventToolCallIds: canvasDispatch.toolCallIds,
        skipEvents: canvasDispatch.hasPersistedEvents(index),
      });
    }
    if (finalFinishReason !== "max_tokens" && snapshots.length >= MAX_MASTRA_STEPS) {
      finalRunStatus = "limit_reached";
      limitReason = "max_turns";
    }
    if (limitReason) {
      await writeAgentEvent(runId, projectId, userId, "error", {
        code: limitReason === "max_tokens" ? "AGENT_MAX_TOKENS" : "AGENT_MAX_TURNS",
        message:
          limitReason === "max_tokens"
            ? "Agent stopped because the model output token limit was reached."
            : `Agent stopped after reaching the ${MAX_MASTRA_STEPS}-turn limit.`,
        retryable: true,
      });
    }
    const finalization = await finalizeAgentRun({
      runId,
      projectId,
      userId,
      status: abort.signal.aborted ? "cancelled" : finalRunStatus,
      assistantSegments: brandKitSnapshot
        ? [...assistantSegments, brandKitSnapshot]
        : assistantSegments,
    });
    if (finalization.status === "deleted") return;
    await stream.writeSSE({
      event: "done",
      data: JSON.stringify({ status: finalRunStatus, limitReason }),
    });
  } catch (error) {
    const timedOut = abort.signal.reason === "agent_v2_runtime_timeout";
    if (abort.signal.aborted && !timedOut) {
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
    const failure = buildAgentRuntimeFailure({
      error,
      timedOut,
      timeoutMs,
      userMessage,
      submittedGenerationTask: toolRecords.some((record) => record.status.generationTask),
    });
    sessionError = failure.message;
    await failAgentRun({
      runId,
      projectId,
      userId,
      message: failure.message,
      code: failure.code,
      retryable: failure.retryable,
      assistantSegments: [
        ...assistantSegments,
        {
          type: "error",
          message: failure.userMessage,
          code: failure.code,
          retryable: failure.retryable,
        },
        ...(brandKitSnapshot ? [brandKitSnapshot] : []),
      ],
    });
    runtimeLogger.error(
      { err: failure.logError, code: failure.code, ...logCtx, protocolViolations },
      "Mastra agent stream error",
    );
    await stream.writeSSE({
      event: "error",
      data: JSON.stringify({
        message: failure.userMessage,
        code: failure.code,
        retryable: failure.retryable,
      }),
    });
  } finally {
    clearTimeout(timer);
    const status: AgentRunTerminalStatus =
      abort.signal.reason === "agent_v2_runtime_timeout" || sessionError
        ? "failed"
        : abort.signal.aborted
          ? "cancelled"
          : finalRunStatus;
    writeSessionLog({
      sessionId: projectId,
      runId,
      userMessageId,
      projectId,
      userId,
      startedAt,
      finishedAt: new Date().toISOString(),
      userMessage,
      model: identity.model,
      status,
      totalTurns: turnLogs.length,
      totalDurationMs: performance.now() - sessionStart,
      finalMessageTexts: allMessageTexts,
      turns: turnLogs,
      error: sessionError,
    });
  }
}
