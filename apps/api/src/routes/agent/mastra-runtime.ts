import { Agent, type AgentExecutionOptionsBase } from "@mastra/core/agent";
import { Mastra } from "@mastra/core/mastra";
import type { FullOutput } from "@mastra/core/stream";
import {
  type AgentInsufficientBalance,
  type AgentMessageSegment,
  type AgentRunTerminalStatus,
  agentRunDoneSchema,
} from "@repo/shared";
import { AgentRunUsageMeter } from "../../lib/agent-model/usage-meter";
import { appLogger } from "../../lib/logger";
import { createTurnLog, type TurnLog, writeSessionLog } from "./agent-logger";
import { failAgentRun, finalizeAgentRun } from "./agent-run-persistence";
import {
  backfillPersistedStepTelemetry,
  type PersistedStepTelemetryUpdate,
  persistAgentTurn,
  persistAgentTurnEvents,
  writeAgentEvent,
} from "./agent-runtime-persistence";
import { buildAssistantActionSegments } from "./assistant-action-segments";
import { waitForCanvasActionAcks } from "./canvas-action-ack-wait";
import { buildCanvasImageObservationMessage, CANVAS_READ_TOOL_NAME } from "./canvas-harness";
import { DocumentReviewReceipts } from "./definition-tool-guard";
import {
  imageOutputCountProcessor,
  readImageOutputCounts,
} from "./deliverables/image-output-count";
import { refreshProgress } from "./deliverables/ledger";
import {
  isInventoryReply,
  progressInstructions,
  progressMarker,
  renderInventory,
} from "./deliverables/progress";
import type { EmitActionContext } from "./emit-action";
import { verifyCopyWithModel } from "./generation-copy-verifier";
import { isGenerationPolicyBlock } from "./generation-policy";
import { ImageReferenceCorrectionError } from "./image-reference-recovery";
import { curateWithModel } from "./inspiration";
import { createLiveDraft } from "./live-draft";
import { createCanvasDispatchPersistence } from "./mastra-canvas-dispatch-persistence";
import { deepSeekStep } from "./mastra-model";
import {
  checkpointContainsAskUser,
  guardQuestionStep,
  readMastraQuestionCheckpoint,
  restoreQuestionExecutionState,
  snapshotQuestionExecutionState,
} from "./mastra-question";
import { buildAgentRuntimeFailure } from "./mastra-runtime-error";
import {
  isRepairableGenerationFailure,
  MAX_MASTRA_STEPS,
  recoverMastraRuntimeOutput,
} from "./mastra-runtime-recovery";
import {
  buildAgentVisibleTextBoundary,
  buildInsufficientBalanceMessage,
  buildIterationSnapshots,
  buildMastraFallbackMessage,
  buildTurnResult,
  canUseGenerationReceipts,
  hashRequest,
  type IterationSnapshot,
  isContentStreamChunk,
  normalizeFinishReason,
  normalizeUsage,
  recordNativeSkillResults,
  recordRejectedToolInputs,
  recordStreamStepChunk,
  resolveStepFirstChunkMs,
  streamFinalText,
  submittedGenerationNotice,
  type ToolRecord,
  toMastraMessages,
  writeTextSegment,
} from "./mastra-runtime-result";
import type { RunMastraAgentRuntimeParams } from "./mastra-runtime-types";
import {
  buildMastraTools,
  type GenerationSiblingRepair,
  generationRepairSlot,
} from "./mastra-tools";
import {
  actionEvidence,
  isUnreviewedReply,
  type ReviewCall,
  ReviewToolHistory,
  reviewWithModel,
} from "./output-review";
import { ProcessorRetryTracker } from "./processor-retry-tracker";
import {
  buildMastraProtocolProcessor,
  canDeliverTextAfterExhaustedCorrections,
  detectMastraProtocolViolation,
  extractCommittedConstraintAnchors,
  MAX_AGENT_PROTOCOL_CORRECTIONS,
} from "./protocol-guard";
import {
  formatResponseLanguageDirective,
  languageRequestedInAnswer,
  usesChineseCopy,
} from "./response-language";
import {
  applyPendingSteering,
  selectedSkillBlock,
  toMastraSteeringMessages,
} from "./runtime-steering";
import {
  buildAgentSkillsProcessors,
  buildAgentSkillsWorkspace,
  getNativeSkills,
  getProductSkillDefinition,
} from "./skill-registry";
import { failedSkillSubmission } from "./skill-runtime";
import { createAgentToolSearchState, SEARCH_TOOLS_NAME } from "./tool-search";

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
  copySources,
  trustedUserText = userMessage,
  aiService,
  generationOverrides,
  referenceCatalog,
  imagePins,
  brandContext,
  brandKitSnapshot,
  moodboardContext,
  canvasShapeIds,
  canvasContext,
  flowGraph,
  flowMedia,
  taskSummaries,
  enableCanvasHarness = false,
  contextBudget,
  waitForCanvasActionAcknowledgements = false,
  ensureGenerationClearance,
  timeoutMs = 120_000,
  steering,
  questions,
  questionState,
}: RunMastraAgentRuntimeParams): Promise<void> {
  const startedAt = new Date().toISOString();
  const sessionStart = performance.now();
  const logCtx = { sessionId: projectId, runId, projectId, engine: "mastra" };
  const turnLogs: TurnLog[] = [];
  const resume = questions?.resume;
  if (resume?.question.kind === "text") {
    request.responseLanguage = languageRequestedInAnswer(resume.answer) ?? request.responseLanguage;
  }
  let awaitingResumeEntry = Boolean(resume?.begin);
  const assistantSegments: AgentMessageSegment[] = [...(resume?.priorSegments ?? [])];
  let segmentsBeforeResult = assistantSegments.length;
  const brandSegments =
    brandKitSnapshot && !assistantSegments.some((s) => s.type === "brand_kit")
      ? [brandKitSnapshot]
      : [];
  const imageSelection = {
    candidate:
      resume?.question.kind === "image"
        ? resume.question.candidates.find((c) => c.id === resume.answer)
        : questionState?.pendingImageTarget,
    used:
      resume?.question.kind === "image" ? false : Boolean(questionState?.pendingImageTargetUsed),
  };
  const batch = { questionStep: questionState?.questionStep ?? false };
  let suspendedCallId: string | undefined;
  const usageMeter = new AgentRunUsageMeter(runId, { deferred: true });
  const allMessageTexts: string[] = [];
  const toolRecords: ToolRecord[] = [];
  const iterations: IterationSnapshot[] = [];
  const protocolViolations: string[] = [];
  const tracker = new ProcessorRetryTracker(() => iterations.length);
  const streamStepFirstChunks: Array<number | null> = [];
  let streamStepIndex = 0;
  let persistedBeforeSuspendCount = 0;
  let receiptOnlyStep: number | undefined;
  const rejectedProposals = new Map<number, string[]>();
  let confirmedImageCall: string | undefined;
  let suppressedImageCallId =
    resume?.question.kind === "image" &&
    resume.stepOffset === 0 &&
    resume.toolCallId === questionState?.suppressedImageCallId
      ? resume.toolCallId
      : undefined;
  let replacedWithReceipt = false;
  let stopAfterIteration = false;
  // A submitted task ends the turn. A rejected generation sibling gets one bounded parameter repair step first.
  let stopAfterSubmission = false;
  const savedRepair: GenerationSiblingRepair | undefined = questionState?.siblingRepair;
  const siblingRepair: GenerationSiblingRepair = {
    rejected: [...(savedRepair?.rejected ?? [])],
    unrepairable: savedRepair?.unrepairable ?? 0,
    attempted: savedRepair?.attempted ?? false,
    remainingSlots: savedRepair?.remainingSlots,
    submittedSignatures: [...(savedRepair?.submittedSignatures ?? [])],
    submittedIntents: [...(savedRepair?.submittedIntents ?? [])],
  };
  let pendingRepairNotice: string | undefined;
  const stopRequested = () => stopAfterIteration || stopAfterSubmission;
  let finalToolGuidance: string | undefined;
  // The final step was rejected after the correction budget, but its text is shown.
  let exhaustedTextDelivered = false;
  const referenceFailure = (code: ImageReferenceCorrectionError["code"]) =>
    new ImageReferenceCorrectionError(
      code,
      usesChineseCopy({ responseLanguage: request.responseLanguage, text: userMessage }),
      toolRecords.some((record) => record.status.generationTask) ||
        assistantSegments.some((s) => s.type === "generation_task"),
      emitCtx.referenceRecovery?.guidance,
    );
  let stepResults: FullOutput<undefined>["steps"] = [];
  let persistenceStarted = false;
  let previousIterationAt = performance.now();
  let firstChunkAt: number | null = null;
  let finalRunStatus: AgentRunTerminalStatus = "completed";
  let blockedReason: AgentInsufficientBalance | undefined;
  let limitReason: "max_tokens" | "max_turns" | null = null;
  let sessionError: string | undefined;
  let liveDraft: ReturnType<typeof createLiveDraft> | undefined;
  let requiredToolName = request.requiredToolName;
  if (
    assistantSegments.some(
      (s) =>
        s.type === "action" && s.action.type === requiredToolName && s.action.status === "success",
    )
  ) {
    requiredToolName = undefined;
  }
  let steeringFailure: unknown;
  let activeSkillBlock = selectedSkillBlock(request);
  let pendingCanvasImages: Array<{ shapeId: string; url: URL }> = [];
  const clearRequiredTool = (toolName: string) => {
    if (requiredToolName === toolName) requiredToolName = undefined;
  };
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
  function snapshotCorrections(index: number, final = false) {
    const codes = final ? tracker.allCodes() : tracker.codesForStep(index);
    if (!suppressedImageCallId || (index !== 0 && !final)) return codes;
    return [
      ...codes,
      replacedWithReceipt ? "IMAGE_NARRATION_REPLACED" : "IMAGE_NARRATION_SUPPRESSED",
    ];
  }
  const persistSnapshots = async (interrupted = false) => {
    // A failed commit may have an unknown outcome. Never reissue a diagnostic write.
    persistenceStarted = true;
    const snapshots = buildIterationSnapshots(iterations, stepResults);
    for (let index = 0; index < snapshots.length; index++) {
      const snapshot = snapshots[index];
      const isFinalNonRetry =
        !interrupted && index === snapshots.length - 1 && snapshot.finishReason !== "retry";
      const processorCorrections = snapshotCorrections(index, isFinalNonRetry);
      const turnResult = await buildTurnResult({
        identity,
        request,
        iteration: snapshot,
        step: stepResults[index],
        toolRecords,
        firstChunkMs: resolveStepFirstChunkMs({
          index,
          snapshot,
          stepFirstChunks: streamStepFirstChunks,
          firstChunkAt,
          sessionStart,
        }),
        processorCorrections,
      });
      turnResult.rejectedToolNames = rejectedProposals.get(index);
      if (index === 0 && suppressedImageCallId) {
        turnResult.discarded = true;
        turnResult.messageTexts = [];
      }
      // Interrupted steps retain raw model text in the trace, but never streamed a visible reply.
      if (interrupted) turnResult.messageTexts = [];
      else if (index === snapshots.length - 1 && (finalToolGuidance || blockedReason)) {
        // Replay the same server text as SSE/history. Never bill discarded model narration.
        turnResult.messageTexts = [...allMessageTexts];
      } else if (index === snapshots.length - 1 && exhaustedTextDelivered) {
        turnResult.messageTexts = [...allMessageTexts];
        turnResult.discarded = false;
      } else if (
        index === snapshots.length - 1 &&
        request.deliverableLedger &&
        (isInventoryReply(snapshot.text) || snapshot.finishReason === "tripwire")
      ) {
        turnResult.messageTexts = [...allMessageTexts];
      }
      const turnIndex = (resume?.stepOffset ?? 0) + index;
      await persistAgentTurn({
        runId,
        turnIndex,
        projectId,
        userId,
        identity,
        turnResult,
        contextBudget,
        skipEventToolCallIds: canvasDispatch.toolCallIds,
        skipEvents: canvasDispatch.hasPersistedEvents(index),
      });
      turnLogs.push(
        createTurnLog(projectId, turnIndex, turnResult.turnLogData, turnResult.anomalies),
      );
    }
    return snapshots.length;
  };
  function currentActionSegments(): AgentMessageSegment[] {
    const statuses = toolRecords.map((record) => record.status);
    return [
      ...statuses.flatMap((status): AgentMessageSegment[] =>
        status.generationTask ? [{ type: "generation_task", ...status.generationTask }] : [],
      ),
      ...buildAssistantActionSegments(statuses),
    ];
  }
  async function persistPartialToolEvents() {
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
  }
  const nativeSkills = flowGraph ? [] : getNativeSkills(request.selectedSkill);
  const toolSearch = createAgentToolSearchState({
    requestToolNames: request.tools.map((tool) => tool.name),
    includeAskUser: Boolean(questions),
    includeNativeSkills: nativeSkills.length > 0,
    initialLoadedTools: [
      ...(questionState?.loadedTools ?? []),
      ...assistantSegments.flatMap((segment) =>
        segment.type === "action" ? [segment.action.type] : [],
      ),
    ],
    requiredToolName,
  });
  function suspensionContext() {
    const hasSiblingRepairState =
      siblingRepair.attempted ||
      siblingRepair.submittedSignatures.length > 0 ||
      siblingRepair.submittedIntents.length > 0;
    const loadedTools = toolSearch.getLoadedToolNames();
    return {
      questionState: {
        ...snapshotQuestionExecutionState(emitCtx, imageSelection.candidate),
        ...(imageSelection.used ? { pendingImageTargetUsed: true } : {}),
        questionStep: batch.questionStep,
        ...(loadedTools.length > 0 ? { loadedTools } : {}),
        ...(iterations.length === 0 && suppressedImageCallId ? { suppressedImageCallId } : {}),
        ...(hasSiblingRepairState
          ? {
              siblingRepair: {
                ...siblingRepair,
                rejected: siblingRepair.rejected?.slice(),
                submittedSignatures: [...siblingRepair.submittedSignatures],
                submittedIntents: [...siblingRepair.submittedIntents],
              },
            }
          : {}),
      },
      request: { ...request, requiredToolName },
      userMessage: emitCtx.userMessage ?? userMessage,
      trustedUserText: emitCtx.trustedUserText,
      copySources: emitCtx.copySources,
      referenceCatalog: emitCtx.referenceCatalog,
      canvasContext: emitCtx.canvasContext,
      canvasShapeIds: emitCtx.canvasShapeIds ? [...emitCtx.canvasShapeIds] : undefined,
      generationOverrides: emitCtx.generationOverrides,
      moodboardContext: emitCtx.moodboardContext,
    };
  }
  function suspensionSegments() {
    return [...assistantSegments, ...currentActionSegments(), ...brandSegments];
  }
  const emitCtx: EmitActionContext = {
    aiService,
    runId,
    userId,
    projectId,
    userMessage,
    responseLanguage: request.responseLanguage,
    copySources: [
      ...(resume && resume.question.kind !== "image" ? [resume.answer].flat() : []),
      ...(copySources ?? [userMessage]),
    ],
    curateImages: curateWithModel(usageMeter.model({ model, identity }, "visual_research")),
    verifyCopy: verifyCopyWithModel(
      usageMeter.model({ model, identity }, "copy_verifier"),
      abort.signal,
    ),
    selectedSkill: request.selectedSkill,
    toolResultTexts: [],
    abortSignal: abort.signal,
    ...restoreQuestionExecutionState(questionState),
    generationOverrides,
    referenceCatalog,
    imagePins,
    brandContext,
    moodboardContext,
    canvasShapeIds: canvasShapeIds ? new Set(canvasShapeIds) : undefined,
    canvasContext,
    flowGraph,
    flowMedia,
    taskSummaries,
    enableCanvasHarness,
    trustedUserText,
    clearRequiredTool,
    beforeCanvasActionDispatch: canvasDispatch.beforeDispatch,
    clearanceWaitByToolCallId: new Map(),
    ensureGenerationClearance,
  };
  try {
    if (brandKitSnapshot && !resume) {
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
        userMessageId,
        engine: "mastra",
        model: identity.model,
        preflightMs: contextBudget?.preflightMs ?? null,
      }),
    });
    // Ordinary chat stays in process; switch before the SDK writes its first recoverable suspension.
    const mastra = questions
      ? new Mastra({ logger: false, storage: resume ? questions.storage : undefined })
      : undefined;
    const tools = buildMastraTools({
      request,
      emitCtx,
      stream,
      toolRecords,
      toolSearch,
      questions,
      imageSelection,
      // A terminal Mastra tripwire can still dispatch tools. Only a narration outage
      // permits execution, after count/framing checks, with receipts verified below.
      canExecute: () => {
        const corrections = tracker.codesForStep(iterations.length);
        return (
          corrections.length === 0 ||
          (receiptOnlyStep === iterations.length &&
            corrections.length === 1 &&
            corrections[0] === "OUTPUT_REVIEW_UNAVAILABLE")
        );
      },
      canAsk: () => !stopRequested() && !abort.signal.aborted,
      beforeSuspend: questions
        ? async (toolCallId, question) => {
            try {
              persistedBeforeSuspendCount = await persistSnapshots(true);
              await persistPartialToolEvents();
              await questions.beforeSuspend?.(
                toolCallId,
                question,
                suspensionContext(),
                suspensionSegments(),
              );
              if (!resume) mastra?.setStorage(questions.storage);
            } catch (error) {
              steeringFailure = error;
              abort.abort("agent_steering_failure");
              throw error;
            }
          }
        : undefined,
      finishWithMessage: (message) => {
        finalToolGuidance = message;
      },
      stop: () => {
        stopAfterIteration = true;
      },
      stopAfterSubmission: () => {
        stopAfterSubmission = true;
      },
      siblingRepair,
      block: (reason) => {
        blockedReason = reason;
        requiredToolName = undefined;
        requiredObservationToolName = undefined;
        stopAfterIteration = true;
      },
      clearRequiredTool,
      requireDecomposition: () => {
        requiredToolName = "decompose_image";
      },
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
    const originalLedgerBlock =
      request.deliverableLedger && progressInstructions(request.deliverableLedger);
    const documentReceipts = new DocumentReviewReceipts();
    emitCtx.documentReceipts = documentReceipts;
    emitCtx.reviewOutput = reviewWithModel(
      usageMeter.model({ model, identity }, "output_review"),
      abort.signal,
      request.initialMessages,
    );
    const toolHistory = new ReviewToolHistory();
    for (const segment of assistantSegments) {
      if (segment.type === "action") toolHistory.record(segment.action.type);
      if (segment.type === "question") toolHistory.record("ask_user");
    }
    const protocolProcessorInput = {
      toolHistory,
      documentReceipts,
      getEvidence: () =>
        actionEvidence(
          [
            ...(flowGraph?.report ? [flowGraph.report] : []),
            ...assistantSegments,
            ...currentActionSegments(),
          ],
          emitCtx.taskSummaries,
          new Map(toolRecords.map(({ tool }) => [tool.toolUseId, tool.input])),
        ),
      getCurrentRequest: () => emitCtx.userMessage ?? userMessage,
      reviewOutput: emitCtx.reviewOutput,
      onRejectedProposal: (names: string[]) => {
        rejectedProposals.set(iterations.length, names);
      },
      replaceImageNarration: (callId: string) => {
        if (resume || iterations.length || !callId?.trim() || callId !== confirmedImageCall)
          return false;
        suppressedImageCallId = callId;
        return true;
      },
      onReviewUnavailable: (calls: ReviewCall[]) => {
        receiptOnlyStep = canUseGenerationReceipts(calls) ? iterations.length : undefined;
      },
      deliverableLedger: request.deliverableLedger,
      getRequiredToolName: () => requiredToolName,
      getCommittedConstraintAnchors: () => extractCommittedConstraintAnchors(emitCtx.canvasContext),
      clearRequiredTool,
      preparatoryToolNames: new Set([
        CANVAS_READ_TOOL_NAME,
        SEARCH_TOOLS_NAME,
        "skill",
        "skill_search",
        "skill_read",
        ...(questions ? ["ask_user"] : []),
      ]),
      trustedUserText,
      getResponseLanguage: () => request.responseLanguage,
      violations: protocolViolations,
      tracker,
    };
    if (questions && resume && questionState?.questionStep === undefined) {
      batch.questionStep = await checkpointContainsAskUser(questions.storage, runId);
    }
    const protocolProcessor = buildMastraProtocolProcessor(protocolProcessorInput);
    const questionGuard = questions
      ? guardQuestionStep(protocolProcessor, batch, tracker, () => request.responseLanguage)
      : undefined;
    const previousMessages = request.initialMessages
      .slice(-5, -1)
      .filter((message) => typeof message.content === "string");
    const countProcessor = imageOutputCountProcessor({
      context: emitCtx,
      tracker,
      currentMessage: () => {
        const current = emitCtx.userMessage ?? userMessage;
        const answers = assistantSegments.flatMap((segment) =>
          segment.type === "question" && segment.question.status === "answered"
            ? [{ question: segment.question.question, answer: segment.question.answer }]
            : [],
        );
        return JSON.stringify({ current, answers, previousMessages });
      },
      enabled: () =>
        !assistantSegments.some((segment) => segment.type === "generation_task") &&
        !requiredToolName &&
        !siblingRepair.attempted &&
        request.tools.some((spec) => spec.name === "generate_image") &&
        !toolRecords.some(
          (record) =>
            record.status.generationTask ||
            (record.status.status === "error"
              ? !isRepairableGenerationFailure(record)
              : record.status.mutatesCanvas),
        ),
      onRejectedProposal: protocolProcessorInput.onRejectedProposal,
      onSingleImageConfirmed: (callId) => {
        if (!iterations.length) confirmedImageCall = callId;
      },
      readCounts: async (message) => {
        try {
          return await readImageOutputCounts(
            usageMeter.model({ model, identity }, "image_output_count"),
            message,
            abort.signal,
          );
        } catch {
          abort.signal.throwIfAborted();
          runtimeLogger.warn(logCtx, "Image count review unavailable");
          return [];
        }
      },
    });
    const agent = new Agent({
      id: "berryon-agent-v2",
      name: "Berryon Agent V2",
      instructions: [
        ...request.system
          .filter((block) => block.text !== originalLedgerBlock)
          .map((block) => block.text),
        NATIVE_TOOL_INSTRUCTION,
        ...(resume && request.responseLanguage
          ? [
              `The user has resumed the conversation. This replaces earlier language instructions until the user changes them again. ${formatResponseLanguageDirective(request.responseLanguage)}`,
            ]
          : []),
        ...(questions
          ? [
              "When decisions require user input, send one ask_user call per independent question. You can ask several in one step. After their answers arrive, use a new step to issue actions with the chosen inputs.",
            ]
          : []),
      ].join("\n\n"),
      model,
      workspace: buildAgentSkillsWorkspace(request.selectedSkill, nativeSkills),
      inputProcessors: flowGraph ? [] : buildAgentSkillsProcessors(request.selectedSkill),
      tools,
      // A narration tripwire short-circuits the remaining processors.
      outputProcessors: [countProcessor, questionGuard?.processor ?? protocolProcessor],
      hooks: questionGuard?.hooks,
      maxProcessorRetries: MAX_AGENT_PROTOCOL_CORRECTIONS,
    });
    mastra?.addAgent(agent);
    const streamOptions: AgentExecutionOptionsBase<unknown> = {
      runId,
      maxSteps: MAX_MASTRA_STEPS,
      stopWhen: stopRequested,
      abortSignal: abort.signal,
      toolCallConcurrency: 1,
      ...(toolSearch.enabled ? { activeTools: toolSearch.getActiveToolNames() } : {}),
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
        if (request.deliverableLedger && (resume || stepNumber > 0)) {
          await refreshProgress(request, projectId, userId);
          protocolProcessorInput.deliverableLedger = request.deliverableLedger;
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
        const system = updatedSystemMessages ?? systemMessages;
        const ledgerBlock =
          request.deliverableLedger && progressInstructions(request.deliverableLedger);
        const currentSystem = ledgerBlock
          ? [
              ...system.filter(
                (message) =>
                  !(
                    message.role === "system" &&
                    typeof message.content === "string" &&
                    message.content.startsWith("Deliverable ledger (server-owned).")
                  ),
              ),
              { role: "system" as const, content: ledgerBlock },
            ]
          : updatedSystemMessages;
        const repairNotice = pendingRepairNotice;
        pendingRepairNotice = undefined;
        const baseSystem = (currentSystem ?? system).filter(
          (message) =>
            !(
              message.role === "system" &&
              typeof message.content === "string" &&
              message.content.startsWith("Sibling repair step (server-owned):")
            ),
        );
        let systemWithRepair: typeof baseSystem | undefined;
        if (repairNotice) {
          systemWithRepair = [...baseSystem, { role: "system" as const, content: repairNotice }];
        } else if (currentSystem || baseSystem.length !== system.length) {
          systemWithRepair = baseSystem;
        }
        if (steeringMessages.length > 0) {
          requiredToolName = request.requiredToolName;
          if (requiredToolName) toolSearch.unlock([requiredToolName]);
          requiredObservationToolName = undefined;
          imageSelection.candidate = undefined;
          imageSelection.used = false;
          protocolProcessorInput.trustedUserText = emitCtx.trustedUserText ?? trustedUserText;
        }
        const canvasImages = pendingCanvasImages;
        pendingCanvasImages = [];
        const flowObservation = flowMedia?.takeObservation(`${runId}-${stepNumber}`) ?? [];
        const canvasObservation = {
          ...(systemWithRepair ? { systemMessages: systemWithRepair } : {}),
          ...(canvasImages.length + flowObservation.length + steeringMessages.length > 0
            ? {
                messages: [
                  ...messages,
                  ...(canvasImages.length > 0
                    ? [buildCanvasImageObservationMessage(runId, toolRecords.length, canvasImages)]
                    : []),
                  ...flowObservation,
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
        if (!requiredToolName) {
          return {
            ...canvasObservation,
            ...(toolSearch.enabled ? { activeTools: toolSearch.getActiveToolNames() } : {}),
          };
        }
        // Decomposition handles its own source picker, price information and confirmations.
        const allowQuestion = questions && requiredToolName !== "decompose_image";
        return {
          ...canvasObservation,
          activeTools: allowQuestion ? [requiredToolName, "ask_user"] : [requiredToolName],
          toolChoice: allowQuestion ? "required" : { type: "tool", toolName: requiredToolName },
        };
      },
      onIterationComplete: async (iteration) => {
        const now = performance.now();
        const stepStartedAt = previousIterationAt;
        const activated = recordNativeSkillResults(iteration, toolRecords);
        if (activated && !emitCtx.selectedSkill) {
          const skill = getProductSkillDefinition(activated);
          if (skill && skill.category !== "style") emitCtx.selectedSkill = skill;
        }
        recordRejectedToolInputs(iteration, toolRecords);
        iterations.push({
          ...iteration,
          startedAt: stepStartedAt,
          durationMs: now - stepStartedAt,
          completedAt: Date.now(),
        });
        previousIterationAt = now;
        const iterationCallIds = new Set(iteration.toolCalls.map((call) => call.id));
        const generationFailures = toolRecords.filter(
          ({ tool, status }) =>
            iterationCallIds.has(tool.toolUseId) &&
            (tool.name === "generate_image" || tool.name === "generate_video") &&
            status.status === "error" &&
            !status.generationTask,
        );
        const repairableFailures = generationFailures.filter(isRepairableGenerationFailure);
        const submittedInBatch =
          stopAfterSubmission &&
          toolRecords.some(
            (record) => iterationCallIds.has(record.tool.toolUseId) && record.status.generationTask,
          );
        if (submittedInBatch && !siblingRepair.attempted) {
          siblingRepair.unrepairable = generationFailures.length;
        }
        if (
          repairableFailures.length > 0 &&
          submittedInBatch &&
          !stopAfterIteration &&
          !blockedReason &&
          !siblingRepair.attempted &&
          !abort.signal.aborted &&
          iteration.iteration < MAX_MASTRA_STEPS
        ) {
          // Without this step the model never sees the sibling error and that request is silently lost.
          siblingRepair.attempted = true;
          siblingRepair.remainingSlots = repairableFailures.length;
          siblingRepair.rejected = repairableFailures.map(({ tool }) =>
            generationRepairSlot(tool, emitCtx),
          );
          siblingRepair.unrepairable = generationFailures.length - repairableFailures.length;
          stopAfterSubmission = false;
          const submittedSummary = toolRecords
            .filter((record) => record.status.generationTask)
            .map((record) => {
              const intent =
                typeof record.tool.input.artifactIntent === "string" &&
                record.tool.input.artifactIntent.trim()
                  ? ` (${record.tool.input.artifactIntent.trim()})`
                  : "";
              return `- ${record.tool.name}${intent} [taskId=${record.status.generationTask!.taskId}]`;
            })
            .join("\n");
          const failedSummary = repairableFailures
            .map(
              (record) =>
                `- ${record.tool.name} [callId=${record.tool.toolUseId}]: ${record.status.error ?? record.status.errorCode}`,
            )
            .join("\n");
          pendingRepairNotice = [
            "Sibling repair step (server-owned): One or more tool calls in the previous step failed while another generation task was already submitted.",
            submittedSummary ? `Already submitted (DO NOT call again):\n${submittedSummary}` : "",
            `Failed call(s) to repair and reissue (at most ${repairableFailures.length}):\n${failedSummary}`,
            "Reissue ONLY the failed call(s) with corrected parameters. Preserve each failed piece's artifactIntent and output count. Do not repeat any already-submitted task.",
          ]
            .filter(Boolean)
            .join("\n");
          return { continue: true };
        }
        if (!steering) {
          if (stopRequested()) return { continue: false };
          return;
        }
        try {
          const hardStop =
            stopRequested() ||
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
    };
    if (resume?.begin) {
      abort.signal.throwIfAborted();
      await resume.begin();
      awaitingResumeEntry = false;
    }
    const getBoundary = () =>
      buildAgentVisibleTextBoundary(
        emitCtx.canvasContext,
        request.responseLanguage ?? userMessage,
        toolRecords,
      );
    liveDraft = createLiveDraft({
      stream,
      isEligible: () =>
        isUnreviewedReply({
          calls: [],
          priorTools: toolHistory.scope,
          evidence: protocolProcessorInput.getEvidence(),
          ledgerAvailable: Boolean(protocolProcessorInput.deliverableLedger),
        }) &&
        !requiredToolName &&
        !requiredObservationToolName &&
        !siblingRepair.attempted &&
        !blockedReason &&
        !stopRequested() &&
        !abort.signal.aborted &&
        tracker.totalCount === 0,
      getBoundary,
      getResponseLanguage: () => request.responseLanguage,
      publish: async (text) => {
        if (
          blockedReason ||
          suppressedImageCallId ||
          abort.signal.aborted ||
          toolRecords.some(({ status }) => isGenerationPolicyBlock(status))
        )
          return false;
        const { messageTexts } = await streamFinalText(text, stream, getBoundary());
        assistantSegments.push(
          ...messageTexts.map((text): AgentMessageSegment => ({ type: "text", content: text })),
        );
        segmentsBeforeResult = assistantSegments.length;
        return messageTexts.length > 0;
      },
    });
    const output = resume
      ? await agent.resumeStream(resume.answer, { ...streamOptions, toolCallId: resume.toolCallId })
      : await agent.stream(toMastraMessages(request.initialMessages), streamOptions);
    for await (const chunk of output.fullStream) {
      const now = performance.now();
      if (firstChunkAt === null && isContentStreamChunk(chunk.type)) firstChunkAt = now;
      streamStepIndex = recordStreamStepChunk(
        chunk.type,
        streamStepIndex,
        streamStepFirstChunks,
        now,
      );
      if (questions && chunk.type === "tool-call-suspended")
        suspendedCallId = chunk.payload.toolCallId;
      await liveDraft.handle(chunk);
    }
    if (steeringFailure) throw steeringFailure;
    let fullOutput = await output.getFullOutput();
    await steering?.close();
    // A resumed output includes steps completed before the question; callbacks cover this leg only.
    stepResults = fullOutput.steps;
    if (resume) stepResults = iterations.length ? stepResults.slice(-iterations.length) : [];
    const saveSuspension = async () => {
      if (!questions || !suspendedCallId) throw new Error("Missing suspended agent question");
      if (persistedBeforeSuspendCount > 0) {
        const stepOffset = resume?.stepOffset ?? 0;
        const updates: PersistedStepTelemetryUpdate[] = [];
        for (let index = 0; index < persistedBeforeSuspendCount; index++) {
          const step = stepResults[index];
          if (!step) continue;
          updates.push({
            turnIndex: stepOffset + index,
            requestHash: hashRequest(step.request?.body),
            usage: normalizeUsage(step.usage),
            processorCorrections: snapshotCorrections(index),
          });
        }
        await backfillPersistedStepTelemetry({ runId, updates, contextBudget });
      }
      const checkpoint = await readMastraQuestionCheckpoint(questions.storage, runId);
      if (!checkpoint || checkpoint.toolCallId !== suspendedCallId)
        throw new Error("Missing recoverable agent question checkpoint");
      await questions.onSuspend({
        ...checkpoint,
        assistantSegments: suspensionSegments(),
        updatedContext: suspensionContext(),
      });
    };
    if (suspendedCallId || fullOutput.finishReason === "suspended") {
      await saveSuspension();
      return;
    }
    abort.signal.throwIfAborted();
    if (emitCtx.referenceRecovery?.exhausted)
      throw referenceFailure(emitCtx.referenceRecovery.exhausted);
    const missing = (siblingRepair.unrepairable ?? 0) + (siblingRepair.remainingSlots ?? 0);
    const policyBlocked = () => toolRecords.some(({ status }) => isGenerationPolicyBlock(status));
    if (policyBlocked()) {
      // The user receives a refusal. Preserve the original block even for a partial batch.
      requiredToolName = undefined;
    } else if (
      toolRecords.some(({ status }) => status.errorCode === "ACTIVE_GENERATION_LIMIT_REACHED")
    ) {
      finalRunStatus = "failed";
    } else if (!blockedReason && missing > 0) {
      finalRunStatus = "failed";
      finalToolGuidance = usesChineseCopy({
        responseLanguage: request.responseLanguage,
        text: userMessage,
      })
        ? `还有 ${missing} 个生成任务未能确认提交。已提交的任务可在画布上查看。`
        : `The canvas shows the submitted tasks. I could not confirm submission for ${missing} more.`;
    }
    const useInventoryAfterCorrection = () =>
      fullOutput.finishReason === "tripwire" &&
      request.deliverableLedger &&
      !requiredToolName &&
      tracker.lastCode() === "UNGROUNDED_DELIVERABLE_CLAIM";
    const verifiedNotice = () => {
      const lastIteration = iterations.at(-1);
      return !blockedReason &&
        !requiredToolName &&
        !finalToolGuidance &&
        finalRunStatus === "completed" &&
        fullOutput.finishReason === "tripwire" &&
        lastIteration?.finishReason === "tripwire" &&
        receiptOnlyStep === iterations.length - 1
        ? submittedGenerationNotice(
            lastIteration.toolCalls,
            toolRecords,
            request.responseLanguage ?? userMessage,
          )
        : undefined;
    };
    const lastIteration = iterations.at(-1);
    if (suppressedImageCallId && iterations.length <= 1 && !blockedReason && !finalToolGuidance) {
      const calls = lastIteration?.toolCalls ?? [];
      const notice =
        calls.length === 1 &&
        calls[0].id === suppressedImageCallId &&
        submittedGenerationNotice(calls, toolRecords, request.responseLanguage ?? userMessage);
      if (!notice) throw new Error("Missing generation receipt after narration replacement");
      finalToolGuidance = notice;
      replacedWithReceipt = true;
    }
    const submissionNotice = verifiedNotice();
    // Spent corrections end the run, but a final reply that only asks, offers or declines is shown.
    exhaustedTextDelivered = Boolean(
      !blockedReason &&
        fullOutput.finishReason === "tripwire" &&
        !useInventoryAfterCorrection() &&
        lastIteration?.finishReason === "tripwire" &&
        canDeliverTextAfterExhaustedCorrections({
          text: lastIteration.text,
          toolCallCount: lastIteration.toolCalls.length,
          corrections: tracker.codesForStep(iterations.length - 1),
          requiredToolName,
          deliverableLedger: request.deliverableLedger,
        }),
    );
    if (submissionNotice) {
      finalToolGuidance = submissionNotice;
      runtimeLogger.warn({ ...logCtx, protocolViolations }, "Using verified generation receipts");
    } else if (exhaustedTextDelivered) {
      runtimeLogger.warn(
        { ...logCtx, protocolViolations },
        "Processor corrections exhausted; delivering the final text reply",
      );
    } else if (
      !blockedReason &&
      !policyBlocked() &&
      fullOutput.finishReason === "tripwire" &&
      !useInventoryAfterCorrection()
    ) {
      throw new Error("Agent V2 protocol violation: processor correction budget exhausted");
    }
    let finalText = lastIteration?.text ?? stepResults.at(-1)?.text ?? "";
    if (useInventoryAfterCorrection()) finalText = progressMarker;
    let finalViolation = detectMastraProtocolViolation({
      deliverableLedger: request.deliverableLedger,
      rawText: finalText,
      stopReason: fullOutput.finishReason ?? "other",
      toolNames: iterations.at(-1)?.toolCalls.map((tool) => tool.name) ?? [],
      requiredToolName,
    });
    if (!blockedReason && !finalToolGuidance && !useInventoryAfterCorrection()) {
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
        protocolProcessorInput,
        stopAfterIteration: stopRequested,
        firstChunkAt,
        previousIterationAt,
        streamStepFirstChunks,
        questionAgent: questions ? agent : undefined,
        onQuestionSuspended: (toolCallId) => {
          suspendedCallId = toolCallId;
        },
      });
      if (recovery.emptyResponseRetried) {
        runtimeLogger.warn(logCtx, "Retried empty Agent V2 response");
      }
      ({ fullOutput, stepResults, finalText, finalViolation, firstChunkAt, previousIterationAt } =
        recovery);
      if (suspendedCallId || fullOutput.finishReason === "suspended") {
        await saveSuspension();
        return;
      }
      abort.signal.throwIfAborted();
      if (emitCtx.referenceRecovery?.exhausted)
        throw referenceFailure(emitCtx.referenceRecovery.exhausted);
      const recoveryNotice = verifiedNotice();
      if (recoveryNotice || policyBlocked()) {
        if (recoveryNotice) finalToolGuidance = recoveryNotice;
        finalViolation = null;
        requiredToolName = undefined;
      } else if (useInventoryAfterCorrection()) {
        finalText = progressMarker;
        finalViolation = null;
      } else if (
        !blockedReason &&
        fullOutput.finishReason === "tripwire" &&
        !exhaustedTextDelivered
      ) {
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
      // Do not present pre-tool promises as a result, or ask the model to repair the block.
      finalText = `<message>${buildInsufficientBalanceMessage(blockedReason, request.responseLanguage ?? userMessage)}</message>`;
    }
    const finalFinishReason = normalizeFinishReason(
      fullOutput.finishReason,
      (iterations.at(-1)?.toolCalls.length ?? 0) > 0,
    );
    if (!blockedReason && finalFinishReason === "max_tokens") {
      finalRunStatus = "limit_reached";
      limitReason = "max_tokens";
    }
    if (request.deliverableLedger && isInventoryReply(finalText)) {
      await refreshProgress(request, projectId, userId);
      finalText = `<message>${renderInventory(request.deliverableLedger, finalText, request.responseLanguage ?? userMessage)}</message>`;
    }
    if (
      !finalToolGuidance &&
      !finalText.trim() &&
      finalRunStatus === "completed" &&
      stopAfterSubmission
    ) {
      finalToolGuidance = submittedGenerationNotice(
        iterations.at(-1)?.toolCalls ?? [],
        toolRecords,
        request.responseLanguage ?? userMessage,
      );
    }
    const textResult = await streamFinalText(
      finalToolGuidance ? `<message>${finalToolGuidance}</message>` : finalText,
      stream,
      getBoundary(),
    );
    allMessageTexts.push(...textResult.messageTexts);
    if (textResult.messageTexts.length === 0 && !abort.signal.aborted && !blockedReason) {
      const fallback = buildMastraFallbackMessage(
        toolRecords,
        request.responseLanguage ?? userMessage,
        limitReason,
      );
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
      ...currentActionSegments(),
    );
    const snapshotCount = await persistSnapshots();
    if (
      !blockedReason &&
      finalFinishReason !== "max_tokens" &&
      (resume?.stepOffset ?? 0) + snapshotCount >= MAX_MASTRA_STEPS
    ) {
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
    if (
      finalRunStatus === "completed" &&
      failedSkillSubmission(emitCtx.selectedSkill, assistantSegments)
    )
      finalRunStatus = "failed";
    const finalization = await finalizeAgentRun({
      runId,
      projectId,
      userId,
      status: finalRunStatus,
      assistantSegments: [...assistantSegments, ...brandSegments],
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
    liveDraft?.reset();
    // Reconciliation can publish a durable pause if saving its Berryon receipt failed.
    if (suspendedCallId) throw error;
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
    if (awaitingResumeEntry) throw error;
    if (!persistenceStarted && (iterations.length || stepResults.length || toolRecords.length)) {
      try {
        await persistSnapshots(true);
        await persistPartialToolEvents();
      } catch (traceError) {
        runtimeLogger.warn(
          { err: traceError, ...logCtx },
          "Could not persist interrupted agent trace",
        );
      }
    }
    if (assistantSegments.length === segmentsBeforeResult) {
      assistantSegments.push(...currentActionSegments());
    }
    if (cancelled) {
      await finalizeAgentRun({
        runId,
        projectId,
        userId,
        status: "cancelled",
        assistantSegments: [...assistantSegments, ...brandSegments],
      });
      return;
    }
    const failure = buildAgentRuntimeFailure({
      error: emitCtx.referenceRecovery?.exhausted
        ? referenceFailure(emitCtx.referenceRecovery.exhausted)
        : error,
      timedOut,
      timeoutMs,
      userMessage: request.responseLanguage ?? userMessage,
      submittedGenerationTask:
        assistantSegments.some((segment) => segment.type === "generation_task") ||
        toolRecords.some((record) => record.status.generationTask),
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
        ...brandSegments,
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
    await usageMeter.flush().catch((flushError) => {
      runtimeLogger.warn({ err: flushError, ...logCtx }, "Could not flush agent usage meter");
    });
    const status: AgentRunTerminalStatus =
      abort.signal.reason === "agent_v2_runtime_timeout" || sessionError
        ? "failed"
        : abort.signal.aborted
          ? "cancelled"
          : finalRunStatus;
    if (!suspendedCallId && !awaitingResumeEntry)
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
