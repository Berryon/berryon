import { createTool } from "@mastra/core/tools";
import {
  type AgentContextInput,
  type AgentQuestionCandidate,
  type AgentQuestionPrompt,
  type AgentSubscriptionRequired,
  agentQuestionAnswerSchema,
  agentQuestionPromptSchema,
  agentSubscriptionRequiredSchema,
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
import { type EmitActionContext, emitPreparedToolAction, prepareToolAction } from "./emit-action";
import { prepareImageEditTarget } from "./image-edit-target";
import { REFERENCE_NOT_FOUND } from "./image-reference-recovery";
import { buildAskUserTool } from "./mastra-question";
import type { ToolRecord } from "./mastra-runtime-result";
import type { RunMastraAgentRuntimeParams } from "./mastra-runtime-types";
import { selectLatestCanvasContext } from "./runtime-steering";
import type { SSEStream } from "./stream-turn";
import { agentToolRegistry } from "./tool-registry";
import { buildToolResult, type ToolUseAction } from "./tool-result";

const MAX_TARGETED_CANVAS_SHAPES = 6;
const MAX_CANVAS_INDEX_SHAPES = 80;
const MODEL_LAYOUT_POSTCONDITION_UNMET = "MODEL_LAYOUT_POSTCONDITION_UNMET";
const PRESENTATION_LAYOUT_REQUEST =
  /(?:一页|最终|最后|成稿|交付).{0,40}(?:提案|方案|画板|排版|展示|汇报)|(?:提案|方案|画板|展示|汇报).{0,40}(?:一页|最终|最后|整理|排好|排版)|\b(?:one[- ]page|final|presentation[- ]ready)\b.{0,60}\b(?:proposal|presentation|board|layout)\b|\b(?:proposal|presentation|board)\b.{0,60}\b(?:one[- ]page|final|arrange|layout)\b/i;

export function buildMastraTools(input: {
  request: AgentModelSessionRequest;
  emitCtx: EmitActionContext;
  stream: SSEStream;
  toolRecords: ToolRecord[];
  questions?: RunMastraAgentRuntimeParams["questions"];
  imageSelection?: { candidate?: AgentQuestionCandidate };
  canAsk?: () => boolean;
  beforeSuspend?: (toolCallId: string, question: AgentQuestionPrompt) => Promise<void>;
  stop: () => void;
  block?: (reason: AgentSubscriptionRequired) => void;
  clearRequiredTool: (toolName: string) => void;
  clearRequiredObservationTool: (toolName: string) => void;
  confirmCanvasAction?: (toolCallId: string) => Promise<CanvasActionAckResult | null>;
  observeCanvasImages: (images: Array<{ shapeId: string; url: URL }>) => void;
}) {
  let blockedMessage: string | undefined;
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
            if (input.questions) {
              const confirmedImage = input.imageSelection?.candidate;
              const resolved = await prepareImageEditTarget(action, input.emitCtx, confirmedImage);
              if ("question" in resolved) {
                await input.beforeSuspend?.(toolCallId, resolved.question);
                await context.agent!.suspend(resolved.question);
                return;
              }
              if ("error" in resolved) {
                blockedMessage = resolved.error;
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
              action = resolved.tool;
              if (confirmedImage && resolved.confirmed) {
                input.emitCtx.confirmedImageTarget = { toolCallId, candidate: confirmedImage };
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
            await emitStatus();
            try {
              // This boundary owns tool lifecycle status, including canvas acknowledgements.
              const toolStream: SSEStream = {
                get aborted() {
                  return input.stream.aborted;
                },
                writeSSE: (event) =>
                  event.event === "action_status"
                    ? Promise.resolve()
                    : input.stream.writeSSE(event),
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
                if (input.imageSelection) input.imageSelection.candidate = undefined;
                // A changed image was caught before submission; this call is still waiting for input.
                input.toolRecords.splice(input.toolRecords.indexOf(record), 1);
                record.status = { ...status, duplicate: true };
                await input.beforeSuspend?.(toolCallId, question);
                await context.agent!.suspend(question);
                return;
              }
              if (
                input.imageSelection &&
                input.emitCtx.confirmedImageTarget?.toolCallId === toolCallId &&
                status.status !== "error"
              ) {
                input.imageSelection.candidate = undefined;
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
                  resultText = `[${toolSpec.name}] Error: ${acknowledgement.error || "Canvas action failed"}`;
                  status = {
                    ...status,
                    status: "error",
                    error: acknowledgement.error || "Canvas action failed",
                  };
                } else {
                  status = { ...status, status: "success" };
                  resultText = `[${toolSpec.name}] Canvas action succeeded`;
                  if (acknowledgement.canvasContext) {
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
              if (status.errorCode === "SUBSCRIPTION_REQUIRED") {
                const reason = agentSubscriptionRequiredSchema.parse({
                  ...status.errorDetails,
                  code: status.errorCode,
                });
                blockedMessage =
                  "Run blocked: subscription required. No further tools were executed.";
                input.block?.(reason);
                input.stop();
              }
              if (toolSpec.name === CANVAS_READ_TOOL_NAME && status.status === "success") {
                input.observeCanvasImages(readCanvasImageUrls(resultText));
              }
              if (toolSucceeded) input.clearRequiredTool(toolSpec.name);
              if (status.status === "success") {
                input.clearRequiredObservationTool(toolSpec.name);
              }
              if (
                status.status === "pending" ||
                (status.status === "dispatched" && !input.confirmCanvasAction)
              ) {
                input.stop();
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
              await emitStatus();
            }
          },
        }),
      ];
    }),
  );
  if (input.questions)
    Object.assign(tools, {
      ask_user: buildAskUserTool(input.emitCtx, input.beforeSuspend, input.canAsk),
    });
  return tools;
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
