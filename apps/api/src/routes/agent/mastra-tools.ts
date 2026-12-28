import { createTool } from "@mastra/core/tools";
import {
  type AgentContextInput,
  type AgentInsufficientBalance,
  type AgentQuestionCandidate,
  type AgentQuestionPrompt,
  agentInsufficientBalanceSchema,
  agentQuestionAnswerSchema,
  agentQuestionPromptSchema,
} from "@repo/shared";
import type { AgentModelSessionRequest } from "../../lib/agent-model/types";
import { buildAssistantActionSegments } from "./assistant-action-segments";
import type { CanvasActionAckResult } from "./canvas-action-ack-wait";
import {
  buildCanvasReadResult,
  CANVAS_READ_TOOL_NAME,
  readCanvasImageUrls,
  toCanvasReadModelOutput,
} from "./canvas-harness";
import {
  briaDecompositionInformation,
  briaDecompositionQuestion,
  briaQuestionAnswer,
  decompositionModeQuestion,
  decompositionOutcome,
  gridSplitDirections,
  standardDecompositionAnswer,
} from "./decompose-intent";
import { briaDecompositionUnavailable } from "./decomposition-availability";
import { imageCallOutputCount } from "./deliverables/image-output-count";
import { type EmitActionContext, emitPreparedToolAction, prepareToolAction } from "./emit-action";
import { describeFlowAcknowledgement, flowRunNotice } from "./flow-tools";
import { generationPolicyNotice, isGenerationPolicyBlock } from "./generation-policy";
import { isRedoSourceQuestion, prepareImageEditTarget } from "./image-edit-target";
import { REFERENCE_NOT_FOUND } from "./image-reference-recovery";
import { buildAskUserTool } from "./mastra-question";
import type { ToolRecord } from "./mastra-runtime-result";
import type { RunMastraAgentRuntimeParams, SiblingRepairState } from "./mastra-runtime-types";
import { usesChineseCopy } from "./response-language";
import { selectLatestCanvasContext } from "./runtime-steering";
import { buildToolActionSignature, type SSEStream } from "./stream-turn";
import { agentToolRegistry } from "./tool-registry";
import { buildToolResult, type ToolUseAction } from "./tool-result";
import { type AgentToolSearchState, SEARCH_TOOLS_NAME } from "./tool-search";

const MAX_TARGETED_CANVAS_SHAPES = 6;
const MAX_CANVAS_INDEX_SHAPES = 80;
const MODEL_LAYOUT_POSTCONDITION_UNMET = "MODEL_LAYOUT_POSTCONDITION_UNMET";
const PRESENTATION_LAYOUT_REQUEST =
  /(?:一页|最终|最后|成稿|交付).{0,40}(?:提案|方案|画板|排版|展示|汇报)|(?:提案|方案|画板|展示|汇报).{0,40}(?:一页|最终|最后|整理|排好|排版)|\b(?:one[- ]page|final|presentation[- ]ready)\b.{0,60}\b(?:proposal|presentation|board|layout)\b|\b(?:proposal|presentation|board)\b.{0,60}\b(?:one[- ]page|final|arrange|layout)\b/i;

export interface GenerationSiblingRepair extends SiblingRepairState {
  rejected?: ReturnType<typeof generationRepairSlot>[];
  unrepairable?: number;
}

export function generationRepairSlot(tool: ToolUseAction, ctx: EmitActionContext) {
  return {
    name: tool.name,
    intent: normalizeArtifactIntent(tool.input),
    count: tool.name === "generate_image" ? imageCallOutputCount(tool.input, ctx) : 1,
  };
}

export function buildMastraTools(input: {
  request: AgentModelSessionRequest;
  emitCtx: EmitActionContext;
  stream: SSEStream;
  toolRecords: ToolRecord[];
  toolSearch?: AgentToolSearchState;
  questions?: RunMastraAgentRuntimeParams["questions"];
  imageSelection?: { candidate?: AgentQuestionCandidate; used?: boolean };
  canExecute?: () => boolean;
  canAsk?: () => boolean;
  beforeSuspend?: (toolCallId: string, question: AgentQuestionPrompt) => Promise<void>;
  stop: () => void;
  /** Ends the turn after a submitted task, unless a sibling call still needs repair. */
  stopAfterSubmission?: () => void;
  /** Tracks already-submitted tasks and repair budget across sibling repair and question resumes. */
  siblingRepair?: GenerationSiblingRepair;
  finishWithMessage?: (message: string) => void;
  block?: (reason: AgentInsufficientBalance) => void;
  clearRequiredTool: (toolName: string) => void;
  requireDecomposition?: () => void;
  clearRequiredObservationTool: (toolName: string) => void;
  confirmCanvasAction?: (toolCallId: string) => Promise<CanvasActionAckResult | null>;
  observeCanvasImages: (images: Array<{ shapeId: string; url: URL }>) => void;
}) {
  let blockedMessage: string | undefined;
  const resume = input.questions?.resume;
  const finishDecomposition = (message: string) => {
    blockedMessage = message;
    input.clearRequiredTool("decompose_image");
    input.finishWithMessage?.(blockedMessage);
    input.stop();
    return blockedMessage;
  };
  const tools = Object.fromEntries(
    input.request.tools.map((toolSpec) => {
      const definition = agentToolRegistry.find((tool) => tool.name === toolSpec.name);
      if (!definition?.handler) throw new Error(`Unknown Agent V2 tool: ${toolSpec.name}`);
      return [
        toolSpec.name,
        createTool({
          id: toolSpec.name,
          description: toolSpec.description,
          inputSchema: definition.inputSchema,
          ...(input.questions
            ? { suspendSchema: agentQuestionPromptSchema, resumeSchema: agentQuestionAnswerSchema }
            : {}),
          ...(toolSpec.name === CANVAS_READ_TOOL_NAME
            ? { toModelOutput: toCanvasReadModelOutput }
            : {}),
          execute: async (toolInput, context) => {
            // Mastra can schedule several serial tool calls in one model step.
            if (blockedMessage) return blockedMessage;
            if (input.canExecute && !input.canExecute()) return "Step rejected before execution.";
            const toolCallId = context.agent?.toolCallId;
            if (!toolCallId) throw new Error(`Missing Mastra tool call ID for ${toolSpec.name}`);
            const groundedToolInput = groundRequiredCanvasRead(
              toolSpec.name,
              toolInput,
              input.request.requiredToolName,
              input.emitCtx,
              input.toolRecords,
            );

            let action = toToolUseAction(toolCallId, toolSpec.name, groundedToolInput);
            const rawAction = action;
            const decompose = action.name === "decompose_image";
            if (
              decompose &&
              input.toolRecords.some(
                (record) => record.status.generationTask?.operation === "decompose",
              )
            )
              return "The layer task is already queued.";
            if (definition.costsCredits) {
              const duplicateNotice = checkDuplicateSiblingRepairCall(action, input.siblingRepair);
              if (duplicateNotice) return duplicateNotice;
            }
            const suspend = async (question: AgentQuestionPrompt) => {
              await input.beforeSuspend?.(toolCallId, question);
              await context.agent!.suspend(question);
            };
            const nativeResume =
              decompose &&
              resume?.toolCallId === toolCallId &&
              context.agent?.resumeData !== undefined &&
              context.agent.resumeData === resume.answer &&
              resume.priorSegments.some(
                (segment) =>
                  segment.type === "question" &&
                  segment.question.runId === input.emitCtx.runId &&
                  segment.question.toolCallId === toolCallId &&
                  segment.question.status === "answered" &&
                  segment.question.answer === resume.answer,
              );
            const resumedMode = nativeResume
              ? standardDecompositionAnswer(resume.question, resume.answer)
              : undefined;
            const briaChoice = nativeResume
              ? briaQuestionAnswer(input.emitCtx, resume.question, resume.answer)
              : undefined;
            if (resumedMode) input.emitCtx.confirmedDecompositionMode = resumedMode;
            if (briaChoice) {
              input.emitCtx.confirmedBriaChoice = briaChoice;
              input.emitCtx.confirmedBriaSourceTaskId =
                briaChoice === "apply" && typeof action.input.sourceTaskId === "string"
                  ? action.input.sourceTaskId
                  : undefined;
            }
            // A priced rerun keeps the original task source across the follow-up call and source picker.
            if (decompose && input.emitCtx.confirmedBriaSourceTaskId) {
              action = {
                ...action,
                input: {
                  ...action.input,
                  sourceTaskId: input.emitCtx.confirmedBriaSourceTaskId,
                  referenceId: undefined,
                },
              };
            }
            const outcome = decompose
              ? decompositionOutcome(input.emitCtx, action.input)
              : undefined;
            if (outcome === "grid") return finishDecomposition(gridSplitDirections(input.emitCtx));
            if (outcome === "information" || outcome === "declined")
              return finishDecomposition(briaDecompositionInformation(input.emitCtx));
            if (outcome === "confirmation_required") {
              const unavailable = briaDecompositionUnavailable(input.emitCtx);
              if (unavailable) return finishDecomposition(unavailable);
              if (nativeResume) return { guidance: "Request a fresh priced confirmation." };
              return input.questions
                ? suspend(briaDecompositionQuestion(input.emitCtx))
                : finishDecomposition(briaDecompositionInformation(input.emitCtx));
            }
            if (input.questions) {
              if ((resumedMode || briaChoice) && resume) {
                input.requireDecomposition?.();
                return {
                  answer: resume.answer,
                  guidance: "Use the user's chosen split mode in a fresh tool call.",
                };
              }
              const choosingRerunSource =
                nativeResume &&
                resume.question.kind === "image" &&
                isRedoSourceQuestion(resume.question.prompt);
              const pickedImage =
                decompose && action.input.sourceTaskId && !choosingRerunSource
                  ? undefined
                  : input.imageSelection?.candidate;
              const forcePickedImage = Boolean(pickedImage) && !input.imageSelection?.used;
              let resolved = await prepareImageEditTarget(
                action,
                input.emitCtx,
                forcePickedImage ? pickedImage : undefined,
              );
              let reusedPickedImage = forcePickedImage;
              if (
                !forcePickedImage &&
                pickedImage &&
                "question" in resolved &&
                resolved.question.kind === "image" &&
                resolved.question.candidates.some((candidate) => candidate.id === pickedImage.id)
              ) {
                resolved = await prepareImageEditTarget(action, input.emitCtx, pickedImage);
                reusedPickedImage = true;
              }
              if ("error" in resolved) {
                blockedMessage = resolved.error;
                if (decompose && input.finishWithMessage) {
                  return finishDecomposition(blockedMessage);
                }
                input.emitCtx.referenceRecovery = {
                  cause: REFERENCE_NOT_FOUND,
                  exhausted: REFERENCE_NOT_FOUND,
                  minimumImages: 1,
                  knownResources: new Set(),
                  guidance: resolved.error,
                };
                input.stop();
                return blockedMessage;
              }
              if (outcome === "mode_required")
                return suspend(decompositionModeQuestion(input.emitCtx));
              if ("question" in resolved) return suspend(resolved.question);
              action = resolved.tool;
              if (reusedPickedImage && pickedImage && resolved.confirmed) {
                input.emitCtx.confirmedImageTarget = { toolCallId, candidate: pickedImage };
              }
            }
            const prepared = await prepareToolAction(
              action,
              input.emitCtx,
              new Set(input.request.tools.map((tool) => tool.name)),
              true,
            );
            if (!prepared.success) {
              const tool = toToolUseAction(toolCallId, toolSpec.name, groundedToolInput);
              const repeatedModelError = input.toolRecords.some(
                (record) =>
                  prepared.status.errorCode?.startsWith("MODEL_") &&
                  record.status.errorCode === prepared.status.errorCode &&
                  record.tool.name === tool.name &&
                  JSON.stringify(record.tool.input) === JSON.stringify(tool.input),
              );
              const resultText = buildToolResult(tool, input.emitCtx.toolResultTexts);
              input.toolRecords.push({ tool, status: prepared.status, resultText });
              if (repeatedModelError) {
                throw new Error("Agent V2 protocol violation after repeated invalid tool input");
              }
              return resultText;
            }
            if (definition.costsCredits) {
              const duplicateNotice = checkDuplicateSiblingRepairCall(
                prepared.action.tool,
                input.siblingRepair,
              );
              if (duplicateNotice) return duplicateNotice;
            }

            const rejected = input.siblingRepair?.rejected;
            let repairIndex = -1;
            if (definition.costsCredits && rejected?.length) {
              const candidate = generationRepairSlot(rawAction, input.emitCtx);
              repairIndex = rejected.findIndex(
                (slot) =>
                  slot.name === candidate.name &&
                  slot.count === candidate.count &&
                  (!slot.intent || slot.intent === candidate.intent),
              );
              if (repairIndex < 0)
                return "Repair only a rejected piece, preserving its intent and number of outputs.";
            }
            const startedAt = performance.now();
            const record: ToolRecord = {
              tool: prepared.action.tool,
              status: { ...prepared.action.baseStatus, status: "pending" },
              resultText: "",
            };
            input.toolRecords.push(record);
            const emitStatus = async () => {
              const segment = buildAssistantActionSegments([record.status])[0];
              if (segment?.type === "action") {
                await input.stream.writeSSE({
                  event: "action_status",
                  data: JSON.stringify(segment.action),
                });
              }
            };
            // Research handlers announce pending only after reserving budget and skipping duplicates.
            const research = toolSpec.name === "web_search" || toolSpec.name === "web_fetch";
            if (!research) await emitStatus();
            try {
              const toolStream: SSEStream = {
                get aborted() {
                  return input.stream.aborted;
                },
                writeSSE: async (event) => {
                  if (
                    event.event !== "action_status" ||
                    (research && JSON.parse(event.data).status === "pending")
                  ) {
                    await input.stream.writeSSE(event);
                  }
                },
              };
              const previousRecovery = input.emitCtx.referenceRecovery;
              let status = await emitPreparedToolAction(prepared.action, toolStream, input.emitCtx);
              if (
                input.questions &&
                status.errorCode === "MODEL_EDIT_TARGET_CHANGED" &&
                input.emitCtx.pendingImageQuestion
              ) {
                const question = input.emitCtx.pendingImageQuestion;
                input.emitCtx.pendingImageQuestion = undefined;
                input.emitCtx.referenceRecovery = previousRecovery;
                input.emitCtx.confirmedImageTarget = undefined;
                if (input.imageSelection) {
                  input.imageSelection.candidate = undefined;
                  input.imageSelection.used = false;
                }
                // A changed image was caught before submission; this call is still waiting for input.
                input.toolRecords.splice(input.toolRecords.indexOf(record), 1);
                record.status = { ...status, duplicate: true };
                return await suspend(question);
              }
              if (
                input.imageSelection &&
                input.emitCtx.confirmedImageTarget?.toolCallId === toolCallId &&
                status.status !== "error"
              ) {
                input.imageSelection.used = true;
              }
              if (status.generationTask && input.siblingRepair) {
                recordSubmittedSiblingCall(rawAction, prepared.action.tool, input.siblingRepair);
                if (repairIndex >= 0) rejected?.splice(repairIndex, 1);
              }
              let resultText = buildToolResult(prepared.action.tool, input.emitCtx.toolResultTexts);
              if (input.emitCtx.referenceRecovery?.exhausted) {
                blockedMessage =
                  "Image reference correction failed. No further tools were executed.";
                input.stop();
              }
              let toolSucceeded = status.status !== "error";
              if (status.status === "dispatched" && input.confirmCanvasAction) {
                const acknowledgement = await input.confirmCanvasAction(status.toolCallId);
                if (!acknowledgement) throw new Error("Canvas action acknowledgement timed out");
                if (acknowledgement.status === "error") {
                  toolSucceeded = false;
                  const failure = acknowledgement.error || "Canvas action failed";
                  resultText =
                    acknowledgement.flowResult && input.emitCtx.flowGraph
                      ? describeFlowAcknowledgement(
                          toolSpec.name,
                          input.emitCtx.flowGraph,
                          acknowledgement.flowResult,
                          failure,
                        )
                      : `[${toolSpec.name}] Error: ${failure}`;
                  status = {
                    ...status,
                    status: "error",
                    error: acknowledgement.error || "Canvas action failed",
                  };
                } else {
                  status = { ...status, status: "success" };
                  resultText = `[${toolSpec.name}] Canvas action succeeded`;
                  if (acknowledgement.flowResult && input.emitCtx.flowGraph) {
                    resultText = describeFlowAcknowledgement(
                      toolSpec.name,
                      input.emitCtx.flowGraph,
                      acknowledgement.flowResult,
                    );
                    if (acknowledgement.flowResult.run) {
                      const { note } = prepared.action.tool.input;
                      const notice = flowRunNotice(
                        input.emitCtx.flowGraph,
                        acknowledgement.flowResult.run,
                        input.request.responseLanguage ?? input.emitCtx.userMessage,
                        toolSpec.name === "edit_media",
                      );
                      input.finishWithMessage?.(
                        typeof note === "string" && note.trim()
                          ? `${note.replace(/[<>]/gu, " ").trim()}\n${notice}`
                          : notice,
                      );
                      input.stop();
                    }
                  } else if (acknowledgement.canvasContext) {
                    const canvasContext = selectLatestCanvasContext(
                      input.emitCtx.canvasContext,
                      acknowledgement.canvasContext,
                    );
                    input.emitCtx.canvasContext = canvasContext;
                    input.emitCtx.canvasShapeIds = new Set(
                      canvasContext.shapes.map((shape) => shape.id),
                    );
                    if (isPositionAction(toolSpec.name)) {
                      resultText = buildVerifiedPositionResult(
                        toolSpec.name,
                        canvasContext,
                        input.emitCtx.taskSummaries,
                      );
                      const layoutIssue = findPresentationLayoutIssue(
                        toolSpec.name,
                        input.emitCtx.userMessage ?? "",
                        prepared.action.tool.input,
                        canvasContext,
                      );
                      if (layoutIssue) {
                        const priorCorrections = input.toolRecords.filter(
                          (record) => record.status.errorCode === MODEL_LAYOUT_POSTCONDITION_UNMET,
                        ).length;
                        toolSucceeded = false;
                        status = {
                          ...status,
                          status: priorCorrections === 0 ? "retry" : "error",
                          error: "Presentation layout postcondition remains unmet",
                          errorCode: MODEL_LAYOUT_POSTCONDITION_UNMET,
                          errorDetails: layoutIssue,
                        };
                        if (priorCorrections === 0) {
                          resultText = buildPresentationLayoutCorrection(layoutIssue);
                        } else {
                          input.clearRequiredTool(toolSpec.name);
                          resultText = `[${toolSpec.name}] Error: The canvas changes persisted, but the verified final layout remains geometrically imbalanced after one correction. Do not claim it is presentation-ready; report the remaining layout issue truthfully.`;
                        }
                      }
                    }
                  } else {
                    input.stop();
                  }
                }
              }
              record.status = status;
              record.resultText = resultText;
              if (isGenerationPolicyBlock(status)) {
                blockedMessage = generationPolicyNotice(
                  input.request.responseLanguage ?? input.emitCtx.userMessage ?? "",
                  input.toolRecords.some((record) => record.status.generationTask) ||
                    Boolean(
                      resume?.priorSegments.some((segment) => segment.type === "generation_task"),
                    ),
                );
                input.finishWithMessage?.(blockedMessage);
                input.stop();
                return blockedMessage;
              }
              if (status.errorCode === "ACTIVE_GENERATION_LIMIT_REACHED") {
                // The remaining serial calls share this account's full queue. Retrying them
                // cannot free capacity and would obscure the original actionable failure.
                blockedMessage = usesChineseCopy({
                  responseLanguage: input.request.responseLanguage,
                  text: input.emitCtx.userMessage,
                })
                  ? "生成队列已满，本轮已停止提交。请等队列有空位后，只重试未提交的部分。"
                  : "The generation queue is full. Submission stopped. When space opens, retry only the pieces that were not submitted.";
                input.finishWithMessage?.(blockedMessage);
                input.stop();
                return blockedMessage;
              }
              if (status.errorCode === "INSUFFICIENT_BALANCE") {
                // A balance failure repeats for every later paid call; stop the run here and
                // hand the top-up decision to the user.
                const reason = agentInsufficientBalanceSchema.safeParse({
                  ...status.errorDetails,
                  code: status.errorCode,
                });
                blockedMessage =
                  "Run blocked: insufficient balance. No further tools were executed.";
                input.block?.(
                  reason.success ? reason.data : { code: "INSUFFICIENT_BALANCE" as const },
                );
                input.stop();
              }
              if (
                decompose &&
                status.errorCode !== "INSUFFICIENT_BALANCE" &&
                status.resultSummary?.submissionFailed === true
              ) {
                const reason = status.error || resultText;
                return finishDecomposition(reason.replace(/[<>]/gu, " "));
              }
              if (toolSpec.name === CANVAS_READ_TOOL_NAME && status.status === "success") {
                input.observeCanvasImages(readCanvasImageUrls(resultText));
              }
              if (toolSucceeded) input.clearRequiredTool(toolSpec.name);
              if (status.status === "success") {
                input.clearRequiredObservationTool(toolSpec.name);
              }
              if (
                status.generationTask?.status === "succeeded" ||
                status.status === "pending" ||
                (status.status === "dispatched" && !input.confirmCanvasAction)
              ) {
                (input.stopAfterSubmission ?? input.stop)();
              }
              return resultText;
            } catch (error) {
              record.status = {
                ...record.status,
                status: "error",
                error: "Tool execution did not complete",
              };
              throw error;
            } finally {
              record.status.durationMs = performance.now() - startedAt;
              const clearanceWaitMs = input.emitCtx.clearanceWaitByToolCallId?.get(toolCallId);
              if (clearanceWaitMs !== undefined) {
                record.clearanceWaitMs = clearanceWaitMs;
              }
              await emitStatus();
            }
          },
        }),
      ];
    }),
  );
  if (input.questions)
    Object.assign(tools, {
      ask_user: buildAskUserTool(
        input.emitCtx,
        input.beforeSuspend,
        input.canAsk,
        finishDecomposition,
      ),
    });
  if (input.toolSearch?.enabled)
    Object.assign(tools, {
      [SEARCH_TOOLS_NAME]: input.toolSearch.buildTool(),
    });
  return tools;
}

function normalizeArtifactIntent(input: Record<string, unknown>): string | undefined {
  if (typeof input.artifactIntent !== "string") return undefined;
  const trimmed = input.artifactIntent.trim();
  return trimmed ? trimmed.toLowerCase() : undefined;
}

function checkDuplicateSiblingRepairCall(
  tool: ToolUseAction,
  repair?: SiblingRepairState,
): string | null {
  if (!repair?.attempted) return null;
  if (repair.submittedSignatures.includes(buildToolActionSignature(tool))) {
    return `[${tool.name}] This task was already submitted in this request. Do not call it again.`;
  }
  const intent = normalizeArtifactIntent(tool.input);
  if (intent && repair.submittedIntents.includes(intent)) {
    return `[${tool.name}] A task for "${String(tool.input.artifactIntent).trim()}" was already submitted in this request. Do not call it again.`;
  }
  if (repair.remainingSlots !== undefined && repair.remainingSlots <= 0) {
    return `[${tool.name}] The failed sibling call(s) have already been repaired and submitted. Do not submit additional tasks.`;
  }
  return null;
}

function recordSubmittedSiblingCall(
  rawTool: ToolUseAction,
  resolvedTool: ToolUseAction,
  repair: SiblingRepairState,
) {
  for (const tool of [rawTool, resolvedTool]) {
    const signature = buildToolActionSignature(tool);
    if (!repair.submittedSignatures.includes(signature)) {
      repair.submittedSignatures.push(signature);
    }
    const intent = normalizeArtifactIntent(tool.input);
    if (intent && !repair.submittedIntents.includes(intent)) {
      repair.submittedIntents.push(intent);
    }
  }
  if (repair.attempted && repair.remainingSlots !== undefined && repair.remainingSlots > 0) {
    repair.remainingSlots -= 1;
  }
}

function toToolUseAction(toolCallId: string, name: string, input: unknown): ToolUseAction {
  return {
    toolUseId: toolCallId,
    name,
    input:
      input && typeof input === "object" && !Array.isArray(input)
        ? (input as Record<string, unknown>)
        : {},
  };
}

function isPositionAction(toolName: string) {
  return toolName === "move_shape" || toolName === "arrange_shapes";
}

function groundRequiredCanvasRead(
  toolName: string,
  toolInput: unknown,
  requiredToolName: string | undefined,
  emitCtx: EmitActionContext,
  toolRecords: ToolRecord[],
) {
  if (
    toolName !== CANVAS_READ_TOOL_NAME ||
    requiredToolName !== CANVAS_READ_TOOL_NAME ||
    toolRecords.some(
      (record) => record.tool.name === CANVAS_READ_TOOL_NAME && record.status.status === "success",
    )
  ) {
    return toolInput;
  }
  const shapeIds = emitCtx.canvasContext?.shapes.map((shape) => shape.id) ?? [];
  if (shapeIds.length > 0 && shapeIds.length <= MAX_TARGETED_CANVAS_SHAPES) {
    return { shapeIds };
  }
  return { shapeOffset: 0, shapeLimit: MAX_CANVAS_INDEX_SHAPES };
}

function buildVerifiedPositionResult(
  toolName: string,
  canvasContext: NonNullable<EmitActionContext["canvasContext"]>,
  taskSummaries: EmitActionContext["taskSummaries"],
) {
  const observation = buildCanvasReadResult(canvasContext, taskSummaries, undefined);
  return `[${toolName}] Canvas action succeeded. Verified post-action canvas state: ${JSON.stringify(observation)}`;
}

function findPresentationLayoutIssue(
  toolName: string,
  userMessage: string,
  toolInput: Record<string, unknown>,
  canvasContext: AgentContextInput,
): Record<string, number> | null {
  if (
    toolName !== "arrange_shapes" ||
    !PRESENTATION_LAYOUT_REQUEST.test(userMessage) ||
    !Array.isArray(toolInput.positions)
  ) {
    return null;
  }
  const targetIds = new Set(
    toolInput.positions.flatMap((position) => {
      if (!position || typeof position !== "object" || Array.isArray(position)) return [];
      const shapeId = (position as Record<string, unknown>).shapeId;
      if (typeof shapeId !== "string") return [];
      return [shapeId.startsWith("shape:") ? shapeId : `shape:${shapeId}`];
    }),
  );
  const shapes = canvasContext.shapes.filter((shape) => targetIds.has(normalizeShapeId(shape.id)));
  if (shapes.length < 3) return null;
  const dominant = shapes.reduce((largest, shape) => (shape.h > largest.h ? shape : largest));
  if (!["script", "text", "note"].includes(dominant.type)) return null;
  const others = shapes.filter((shape) => shape.id !== dominant.id);
  const sortedHeights = others.map((shape) => shape.h).sort((a, b) => a - b);
  const medianOtherHeight = sortedHeights[Math.floor(sortedHeights.length / 2)] ?? 0;
  const minX = Math.min(...shapes.map((shape) => shape.x));
  const minY = Math.min(...shapes.map((shape) => shape.y));
  const maxX = Math.max(...shapes.map((shape) => shape.x + shape.w));
  const maxY = Math.max(...shapes.map((shape) => shape.y + shape.h));
  const unionArea = Math.max(1, (maxX - minX) * (maxY - minY));
  const occupiedArea = shapes.reduce((sum, shape) => sum + shape.w * shape.h, 0);
  const otherMinY = Math.min(...others.map((shape) => shape.y));
  const otherMaxY = Math.max(...others.map((shape) => shape.y + shape.h));
  const heightRatio = dominant.h / Math.max(1, medianOtherHeight);
  const otherSpanRatio = (otherMaxY - otherMinY) / Math.max(1, maxY - minY);
  const fillRatio = occupiedArea / unionArea;
  if (heightRatio < 3 || otherSpanRatio > 0.5 || fillRatio >= 0.6) return null;
  return {
    heightRatio: roundMetric(heightRatio),
    otherSpanRatio: roundMetric(otherSpanRatio),
    fillRatio: roundMetric(fillRatio),
  };
}

function buildPresentationLayoutCorrection(issue: Record<string, number>) {
  // ponytail: one geometry-based correction; add richer visual lint only after a Gate proves it is needed.
  return `[System correction: The canvas action persisted, but the verified one-page proposal remains geometrically imbalanced (dominant text height ${issue.heightRatio}x peer height; other content spans ${Math.round((issue.otherSpanRatio ?? 0) * 100)}% of the group height; filled area ${Math.round((issue.fillRatio ?? 0) * 100)}%). Retry arrange_shapes once using the actual post-action bounds. Widen and shorten the long text card or distribute the other assets across the available height while preserving the requested reading order and protected constraints.]`;
}

function normalizeShapeId(shapeId: string) {
  return shapeId.startsWith("shape:") ? shapeId : `shape:${shapeId}`;
}

function roundMetric(value: number) {
  return Math.round(value * 100) / 100;
}
