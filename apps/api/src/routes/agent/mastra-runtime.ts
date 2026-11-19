import { Agent } from "@mastra/core/agent";
import type { FullOutput } from "@mastra/core/stream";
import {
  type AgentMessageSegment,
  type AgentRunTerminalStatus,
  type AgentSubscriptionRequired,
  agentRunDoneSchema,
} from "@repo/shared";
import { appLogger } from "../../lib/logger";
import { createTurnLog, type TurnLog, writeSessionLog } from "./agent-logger";
import { failAgentRun, finalizeAgentRun } from "./agent-run-persistence";
import {
  persistAgentTurn,
  persistAgentTurnEvents,
  writeAgentEvent,
} from "./agent-runtime-persistence";
import { buildAssistantActionSegments } from "./assistant-action-segments";
import { waitForCanvasActionAcks } from "./canvas-action-ack-wait";
import { buildCanvasImageObservationMessage, CANVAS_READ_TOOL_NAME } from "./canvas-harness";
import type { EmitActionContext } from "./emit-action";
import { ImageReferenceCorrectionError } from "./image-reference-recovery";
import { createCanvasDispatchPersistence } from "./mastra-canvas-dispatch-persistence";
import { deepSeekStep } from "./mastra-model";
import { buildAgentRuntimeFailure } from "./mastra-runtime-error";
import { MAX_MASTRA_STEPS, recoverMastraRuntimeOutput } from "./mastra-runtime-recovery";
import {
  buildAgentVisibleTextBoundary,
  buildIterationSnapshots,
  buildMastraFallbackMessage,
  buildTurnResult,
  type IterationSnapshot,
  normalizeFinishReason,
  recordNativeSkillResults,
  streamFinalText,
  type ToolRecord,
  toMastraMessages,
  writeTextSegment,
} from "./mastra-runtime-result";
import type { RunMastraAgentRuntimeParams } from "./mastra-runtime-types";
import { buildMastraTools } from "./mastra-tools";
import {
  buildMastraProtocolProcessor,
  detectMastraProtocolViolation,
  extractCommittedConstraintAnchors,
  extractCommittedIdentityAnchors,
  MAX_AGENT_PROTOCOL_CORRECTIONS,
} from "./protocol-guard";
import {
  applyPendingSteering,
  selectedSkillBlock,
  toMastraSteeringMessages,
} from "./runtime-steering";
import { getNativeSkills } from "./skill-registry";

const NATIVE_TOOL_INSTRUCTION =
  "Use native tools for actions. Wrap conversational text in <message> tags; tool calls belong in native tool-call fields.";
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
  referenceCatalog,
  brandContext,
  brandKitSnapshot,
  moodboardContext,
  canvasShapeIds,
  canvasContext,
  taskSummaries,
  enableCanvasHarness = false,
  contextBudget,
  waitForCanvasActionAcknowledgements = false,
  ensureGenerationClearance,
  timeoutMs = 120_000,
  steering,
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
  const referenceFailure = (code: ImageReferenceCorrectionError["code"]) =>
    new ImageReferenceCorrectionError(
      code,
      userMessage,
      toolRecords.some((record) => record.status.generationTask),
    );
  let stepResults: FullOutput<undefined>["steps"] = [];
  let persistenceStarted = false;
  let previousIterationAt = performance.now();
  let firstChunkAt: number | null = null;
  let finalRunStatus: AgentRunTerminalStatus = "completed";
  let blockedReason: AgentSubscriptionRequired | undefined;
  let limitReason: "max_tokens" | "max_turns" | null = null;
  let sessionError: string | undefined;
  let requiredToolName = request.requiredToolName;
  let steeringFailure: unknown;
  let activeSkillBlock = selectedSkillBlock(request);
  let pendingCanvasImages: Array<{ shapeId: string; url: URL }> = [];
  const clearRequiredTool = (toolName: string) => {
    if (requiredToolName === toolName) requiredToolName = undefined;
  };
  const hasSuccessfulToolResult = () => toolRecords.some((x) => x.status.status === "success");
  const modelSettings = {
    maxOutputTokens: request.maxOutputTokens,
    ...deepSeekStep(identity, request.requiredToolName),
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
  const persistSnapshots = async (interrupted = false) => {
    // A failed commit may have an unknown outcome. Never reissue a diagnostic write.
    persistenceStarted = true;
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
      // Interrupted steps retain raw model text in the trace, but never streamed a visible reply.
      if (interrupted) turnResult.messageTexts = [];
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
      turnLogs.push(createTurnLog(projectId, index, turnResult.turnLogData, turnResult.anomalies));
    }
    return snapshots.length;
  };
  const emitCtx: EmitActionContext = {
    aiService,
    runId,
    userId,
    projectId,
    userMessage,
    selectedSkill: request.selectedSkill,
    toolResultTexts: [],
    abortSignal: abort.signal,
    webSearchBudget: { attempts: 0 },
    webFetchBudget: { attempts: 0, urls: new Set() },
    generationOverrides,
    referenceCatalog,
    brandContext,
    moodboardContext,
    canvasShapeIds: canvasShapeIds ? new Set(canvasShapeIds) : undefined,
    canvasContext,
    taskSummaries,
    enableCanvasHarness,
    trustedUserText,
    clearRequiredTool,
    beforeCanvasActionDispatch: canvasDispatch.beforeDispatch,
    ensureGenerationClearance,
  };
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
        engine: "mastra",
        model: identity.model,
        preflightMs: contextBudget?.preflightMs ?? null,
      }),
    });
    const tools = buildMastraTools({
      request,
      emitCtx,
      stream,
      toolRecords,
      stop: () => {
        stopAfterIteration = true;
      },
      block: (reason) => {
        blockedReason = reason;
        requiredToolName = undefined;
        requiredObservationToolName = undefined;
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
      skills: getNativeSkills(request.selectedSkill),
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
      prepareStep: async ({ messages, systemMessages, stepNumber }) => {
        let steeringMessages: Awaited<ReturnType<typeof applyPendingSteering>>;
        try {
          steeringMessages = await applyPendingSteering({
            controller: steering,
            request,
            ctx: emitCtx,
            stream,
            signal: abort.signal,
            stepIndex: stepNumber,
          });
          abort.signal.throwIfAborted();
        } catch (error) {
          if (!abort.signal.aborted) {
            steeringFailure = error;
            abort.abort("agent_steering_failure");
          }
          throw error;
        }
        const nextSkillBlock = selectedSkillBlock(request);
        const updatedSystemMessages =
          activeSkillBlock !== nextSkillBlock
            ? [
                ...systemMessages.map((message) =>
                  message.role === "system" && activeSkillBlock
                    ? { ...message, content: message.content.replace(activeSkillBlock, "") }
                    : message,
                ),
                ...(nextSkillBlock ? [{ role: "system" as const, content: nextSkillBlock }] : []),
              ]
            : undefined;
        activeSkillBlock = nextSkillBlock;
        if (steeringMessages.length > 0) {
          requiredToolName = undefined;
          requiredObservationToolName = undefined;
          protocolProcessorInput.trustedUserText = emitCtx.trustedUserText ?? trustedUserText;
        }
        const canvasImages = pendingCanvasImages;
        pendingCanvasImages = [];
        const canvasObservation = {
          ...(updatedSystemMessages ? { systemMessages: updatedSystemMessages } : {}),
          ...(canvasImages.length > 0 || steeringMessages.length > 0
            ? {
                messages: [
                  ...messages,
                  ...(canvasImages.length > 0
                    ? [buildCanvasImageObservationMessage(runId, toolRecords.length, canvasImages)]
                    : []),
                  ...toMastraSteeringMessages(steeringMessages, runId, stepNumber),
                ],
              }
            : {}),
          modelSettings: {
            ...modelSettings,
            ...deepSeekStep(identity, requiredObservationToolName ?? requiredToolName),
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
      onIterationComplete: async (iteration) => {
        const now = performance.now();
        recordNativeSkillResults(iteration, toolRecords);
        iterations.push({ ...iteration, durationMs: now - previousIterationAt });
        previousIterationAt = now;
        if (!steering) {
          if (stopAfterIteration) return { continue: false };
          return;
        }
        try {
          const hardStop =
            stopAfterIteration ||
            abort.signal.aborted ||
            blockedReason ||
            iteration.iteration >= MAX_MASTRA_STEPS ||
            normalizeFinishReason(iteration.finishReason, iteration.toolCalls.length > 0) ===
              "max_tokens" ||
            iteration.finishReason === "tripwire";
          if (hardStop) {
            await steering.close();
            return { continue: false };
          }
          if (iteration.isFinal) return { continue: await steering.closeOrDrain() };
        } catch (error) {
          // Mastra logs and swallows callback failures; carry this failure to the outer runtime.
          steeringFailure = error;
          abort.abort("agent_steering_failure");
          return { continue: false };
        }
      },
    });
    for await (const _chunk of output.fullStream) {
      if (firstChunkAt === null) firstChunkAt = performance.now();
    }
    if (steeringFailure) throw steeringFailure;
    let fullOutput = await output.getFullOutput();
    await steering?.close();
    stepResults = fullOutput.steps;
    abort.signal.throwIfAborted();
    if (emitCtx.referenceRecovery?.exhausted)
      throw referenceFailure(emitCtx.referenceRecovery.exhausted);
    if (!blockedReason && fullOutput.finishReason === "tripwire") {
      throw new Error("Agent V2 protocol violation: processor correction budget exhausted");
    }
    let finalText = iterations.at(-1)?.text || fullOutput.text;
    let finalViolation = detectMastraProtocolViolation({
      rawText: finalText,
      stopReason: fullOutput.finishReason ?? "other",
      toolNames: iterations.at(-1)?.toolCalls.map((tool) => tool.name) ?? [],
      requiredToolName,
      hasSuccessfulToolResult: hasSuccessfulToolResult(),
    });
    if (!blockedReason) {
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
        runtimeLogger.warn(logCtx, "Retried empty Agent V2 response");
      }
      ({ fullOutput, stepResults, finalText, finalViolation, firstChunkAt, previousIterationAt } =
        recovery);
      abort.signal.throwIfAborted();
      if (emitCtx.referenceRecovery?.exhausted)
        throw referenceFailure(emitCtx.referenceRecovery.exhausted);
      if (!blockedReason && fullOutput.finishReason === "tripwire") {
        throw new Error("Agent V2 protocol violation: processor correction budget exhausted");
      }
      if (!blockedReason && finalViolation) {
        throw new Error(`Agent V2 protocol violation after retries: ${finalViolation}`);
      }
      if (!blockedReason && requiredToolName) {
        throw new Error(
          `Agent V2 protocol violation after retries: required tool ${requiredToolName} did not succeed`,
        );
      }
    }
    if (blockedReason) {
      finalRunStatus = "blocked";
      // Do not present pre-tool promises as a result, or ask the model to repair a paywall.
      finalText = "";
    }
    const finalFinishReason = normalizeFinishReason(
      fullOutput.finishReason,
      (iterations.at(-1)?.toolCalls.length ?? 0) > 0,
    );
    if (!blockedReason && finalFinishReason === "max_tokens") {
      finalRunStatus = "limit_reached";
      limitReason = "max_tokens";
    }
    const textResult = await streamFinalText(
      finalText,
      stream,
      buildAgentVisibleTextBoundary(emitCtx.canvasContext, userMessage, toolRecords),
    );
    allMessageTexts.push(...textResult.messageTexts);
    if (textResult.messageTexts.length === 0 && !abort.signal.aborted && !blockedReason) {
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
    const snapshotCount = await persistSnapshots();
    if (!blockedReason && finalFinishReason !== "max_tokens" && snapshotCount >= MAX_MASTRA_STEPS) {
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
    abort.signal.throwIfAborted();
    await steering?.close();
    const finalization = await finalizeAgentRun({
      runId,
      projectId,
      userId,
      status: finalRunStatus,
      assistantSegments: brandKitSnapshot
        ? [...assistantSegments, brandKitSnapshot]
        : assistantSegments,
    });
    if (finalization.status !== "finalized") return;
    await stream.writeSSE({
      event: "done",
      data: JSON.stringify({
        ...agentRunDoneSchema.parse({ runId, status: finalRunStatus, reason: blockedReason }),
        limitReason,
      }),
    });
  } catch (error) {
    clearTimeout(timer);
    const timedOut = abort.signal.reason === "agent_v2_runtime_timeout";
    const cancelled =
      abort.signal.aborted && !timedOut && abort.signal.reason !== "agent_steering_failure";
    await steering?.close().catch((closeError) => {
      runtimeLogger.warn(
        { err: closeError, ...logCtx },
        "Could not close steering after runtime failure",
      );
    });
    if (!persistenceStarted && (iterations.length || stepResults.length || toolRecords.length)) {
      try {
        await persistSnapshots(true);
        // Tools can finish before Mastra delivers the iteration-complete callback.
        const completedCalls = new Set(
          iterations.flatMap((iteration) => iteration.toolCalls.map((call) => call.id)),
        );
        const partial = toolRecords.filter((record) => !completedCalls.has(record.tool.toolUseId));
        if (partial.length > 0) {
          await persistAgentTurnEvents({
            runId,
            projectId,
            userId,
            turnResult: {
              protocolViolation: null,
              messageTexts: [],
              toolUseBlocks: partial.map((record) => record.tool),
              toolStatuses: partial.map((record) => record.status),
            },
            skipEventToolCallIds: canvasDispatch.toolCallIds,
          });
        }
      } catch (traceError) {
        runtimeLogger.warn(
          { err: traceError, ...logCtx },
          "Could not persist interrupted agent trace",
        );
      }
    }
    if (assistantSegments.length === 0) {
      assistantSegments.push(
        ...buildAssistantActionSegments(toolRecords.map((record) => record.status)),
      );
      for (const record of toolRecords) {
        if (record.status.generationTask) {
          assistantSegments.push({ type: "generation_task", ...record.status.generationTask });
        }
      }
    }
    if (cancelled) {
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
      error: emitCtx.referenceRecovery?.exhausted
        ? referenceFailure(emitCtx.referenceRecovery.exhausted)
        : error,
      timedOut,
      timeoutMs,
      userMessage,
      submittedGenerationTask: toolRecords.some((record) => record.status.generationTask),
    });
    const persistedFailure = await failAgentRun({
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
    if (persistedFailure.status !== "failed") return;
    sessionError = failure.message;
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
