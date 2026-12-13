import { appLogger } from "../../lib/logger";
import { mediaResourceKey } from "../../lib/media-resource-access";
import {
  extractCommittedConstraintAnchors,
  listContent,
  requiresDesignReview,
} from "./definition-tool-guard";
import { unsupportedGenerationCopy } from "./generation-tool-guard";
import { prepareImageEditTarget } from "./image-edit-target";
import { REFERENCE_LIMIT_EXCEEDED, REFERENCE_NOT_FOUND } from "./image-reference-recovery";
import { reviewStep } from "./output-review";
import { availableImageReferences, resolveSelectedReferenceImages } from "./prompt-messages";
import { buildAgentProtocolCorrectionText } from "./protocol-guard";
import { readReferenceCopy } from "./reference-cards";
import { exceedsDeliveryFrame, resolveRelativeMoveInput } from "./relative-placement";
import type {
  AgentToolHandler,
  EmitActionContext,
  SSEStream,
  ToolExecutionStatus,
} from "./tool-execution";
import { DECOMPOSITION_MODE_REQUIRED, resolveDecompositionSubmission } from "./tool-handlers";
import { type AgentRuntimeToolDefinition, getAgentToolDefinition } from "./tool-registry";
import type { ToolUseAction, UntrustedToolUseCall } from "./tool-result";

export type {
  EmitActionContext,
  GenerationOverrides,
  SSEStream,
  ToolExecutionStatus,
} from "./tool-execution";
export { DECOMPOSITION_MODE_REQUIRED } from "./tool-handlers";

const actionLogger = appLogger.child({ component: "agent-emit-action" });
const MAX_VALIDATION_ERROR_LENGTH = 500;
export const MODEL_TOOL_INPUT_INVALID = "MODEL_TOOL_INPUT_INVALID";
const MODEL_CANVAS_SHAPE_NOT_FOUND = "MODEL_CANVAS_SHAPE_NOT_FOUND";
const MODEL_CANVAS_ACTION_NO_OP = "MODEL_CANVAS_ACTION_NO_OP";
const MODEL_CANVAS_RELATION_INVALID = "MODEL_CANVAS_RELATION_INVALID";

type ToolStatusBase = Omit<ToolExecutionStatus, "status" | "error" | "taskId" | "generationTask">;

export interface PreparedToolAction {
  tool: ToolUseAction;
  definition: AgentRuntimeToolDefinition & { handler: AgentToolHandler };
  baseStatus: ToolStatusBase;
}

export type PrepareToolActionResult =
  | { success: true; action: PreparedToolAction }
  | { success: false; status: ToolExecutionStatus };

export async function emitToolAction(
  tool: UntrustedToolUseCall,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<ToolExecutionStatus> {
  const prepared = await prepareToolAction(tool, ctx);
  if (!prepared.success) return prepared.status;
  return emitPreparedToolAction(prepared.action, stream, ctx);
}

export async function prepareToolAction(
  tool: UntrustedToolUseCall,
  ctx: EmitActionContext,
  allowedToolNames?: ReadonlySet<string>,
  enforceProtocolGuards = false,
): Promise<PrepareToolActionResult> {
  const definition = getAgentToolDefinition(tool.name);
  const baseStatus: ToolStatusBase = {
    toolCallId: tool.toolUseId,
    toolName: tool.name,
    labelKey: definition?.renderHint.labelKey,
    mutatesCanvas: definition?.mutatesCanvas,
    costsCredits: definition?.costsCredits,
  };

  // Skills supply instructions. The session owns tool permissions. Signed
  // deliverable submissions use submitQuotedChat and never enter this loop.
  if (allowedToolNames && !allowedToolNames.has(tool.name)) {
    const error = `Tool not available for this session: ${tool.name}`;
    actionLogger.warn({ toolName: tool.name, toolCallId: tool.toolUseId }, error);
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[${tool.name}] Error: ${error}`,
    });
    return { success: false, status: { ...baseStatus, status: "error", error } };
  }

  if (!definition?.handler) {
    const error = `Unknown tool: ${tool.name}`;
    actionLogger.warn({ toolName: tool.name, toolCallId: tool.toolUseId }, error);
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[${tool.name}] Error: ${error}`,
    });
    return { success: false, status: { ...baseStatus, status: "error", error } };
  }

  const parsedInput = await definition.inputSchema.safeParseAsync(tool.input);
  if (!parsedInput.success || !isRecord(parsedInput.data)) {
    const issues = parsedInput.success
      ? [{ code: "invalid_type", path: [], message: "Expected an input object." }]
      : parsedInput.error.issues.map((issue) => ({
          code: issue.code,
          path: issue.path,
          message:
            issue.code === "unrecognized_keys"
              ? "Remove keys not defined in the tool schema."
              : issue.message,
        }));
    const error = buildValidationError(tool.name, issues);
    actionLogger.warn(
      { toolName: tool.name, toolCallId: tool.toolUseId, issues },
      "rejected invalid model tool input",
    );
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[System correction: ${error}. Retry the same tool with schema-valid values, correcting the fields above. Reuse already returned tool results for unaffected fields. Do not mention this implementation error to the user.]`,
    });
    return {
      success: false,
      status: { ...baseStatus, status: "error", error, errorCode: MODEL_TOOL_INPUT_INVALID },
    };
  }

  if (tool.name === "decompose_image") {
    const decision = resolveDecompositionSubmission(ctx, parsedInput.data);
    if ("guidance" in decision) {
      return rejectGuardedToolInput({
        baseStatus,
        tool,
        ctx,
        errorCode: DECOMPOSITION_MODE_REQUIRED,
        correction: decision.guidance,
      });
    }
  }
  if (enforceProtocolGuards || ctx.documentReceipts) {
    const anchors = extractCommittedConstraintAnchors(ctx.canvasContext);
    if (
      requiresDesignReview(tool.name, anchors) &&
      !ctx.documentReceipts?.matches(tool.toolUseId, tool.name, parsedInput.data, anchors)
    ) {
      // Native resume can restore a suspended tool without replaying its output processor.
      // Recheck that candidate if the original receipt is missing or its target changed.
      const violation = ctx.reviewOutput
        ? await reviewStep(
            {
              reply: "",
              calls: [{ toolName: tool.name, toolCallId: tool.toolUseId, args: parsedInput.data }],
              constraints: anchors,
              userMessage: ctx.userMessage ?? "",
              previousUserContext: ctx.trustedUserText?.slice(-4096),
              ledgerAvailable: false,
              evidence: [],
            },
            ctx.reviewOutput,
          )
        : "OUTPUT_REVIEW_UNAVAILABLE";
      if (violation)
        return rejectGuardedToolInput({
          baseStatus,
          tool,
          ctx,
          errorCode: "MODEL_DOCUMENT_REVIEW_REQUIRED",
          correction: buildAgentProtocolCorrectionText(violation),
        });
    }
  }
  let trustedInput = parsedInput.data;
  if (tool.name === "create_script" || tool.name === "update_script") {
    const content = listContent.safeParse(trustedInput.content);
    if (content.success)
      trustedInput = {
        ...trustedInput,
        content: content.data.items.map((item) => `- ${item}`).join("\n"),
      };
  }
  if (tool.name === "generate_image" || tool.name === "generate_video") {
    const lines = trustedInput.visibleCopy as string[];
    const unsupported = await unsupportedGenerationCopy(
      lines,
      ctx,
      (ids) => readReferenceCopy(ctx.projectId, ctx.userId, ids),
      trustedInput.referenceIds,
    );
    if (unsupported.length) {
      return rejectGuardedToolInput({
        baseStatus,
        tool,
        ctx,
        errorCode: "MODEL_UNSUPPORTED_PROVENANCE",
        correction: `These lines lack supporting project evidence: ${JSON.stringify(unsupported)}. Use supplied wording, omit the lines, or ask the user to confirm them. Keep lettering out of art direction.`,
      });
    }
  }

  const missingShapeCount = getReferencedShapeIds(tool.name, trustedInput).filter(
    (shapeId) => !hasCanvasShape(ctx.canvasShapeIds, shapeId),
  ).length;
  if (missingShapeCount > 0) {
    const error = `Invalid canvas shape reference for tool ${tool.name}`;
    actionLogger.warn(
      { toolName: tool.name, toolCallId: tool.toolUseId, missingShapeCount },
      "rejected model tool input with unknown canvas shape ids",
    );
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[System correction: One or more ${tool.name} shape IDs do not exactly match the current canvas. Retry the same tool using the exact case-sensitive IDs from the current canvas context. Do not mention this implementation error to the user.]`,
    });
    return {
      success: false,
      status: {
        ...baseStatus,
        status: "error",
        error,
        errorCode: MODEL_CANVAS_SHAPE_NOT_FOUND,
        errorDetails: { missingShapeCount },
      },
    };
  }

  const guardedInput =
    tool.name === "move_shape"
      ? resolveRelativeMoveInput(trustedInput, ctx.canvasContext?.shapes)
      : trustedInput;
  if (!guardedInput) {
    return rejectGuardedToolInput({
      baseStatus,
      tool,
      ctx,
      errorCode: MODEL_CANVAS_RELATION_INVALID,
      correction:
        "[System correction: The relative move could not be resolved from the current canvas bounds. Read the referenced shapes, then retry move_shape with valid current shape IDs and one relative destination. Do not guess absolute coordinates.]",
    });
  }
  if (exceedsDeliveryFrame(tool.name, guardedInput, ctx.canvasContext?.shapes)) {
    return rejectGuardedToolInput({
      baseStatus,
      tool,
      ctx,
      errorCode: "MODEL_DELIVERY_FRAME_OVERFLOW",
      correction:
        "[System correction: A proposed slot extends beyond its delivery frame. Use frame-local coordinates and its current width and height. Wrap the cards into additional rows if needed and retry the complete arrangement.]",
    });
  }
  if (isNoOpPositionAction(tool.name, guardedInput, ctx)) {
    return rejectGuardedToolInput({
      baseStatus,
      tool,
      ctx,
      errorCode: MODEL_CANVAS_ACTION_NO_OP,
      correction: `[System correction: The previous ${tool.name} input would not move or resize any shape. Make the smallest real position change that resolves the user-approved issue, or answer truthfully that no conforming change is needed. Do not claim the canvas was updated.]`,
    });
  }
  return {
    success: true,
    action: {
      tool: { ...tool, input: guardedInput } as ToolUseAction,
      definition: definition as AgentRuntimeToolDefinition & { handler: AgentToolHandler },
      baseStatus,
    },
  };
}

export async function emitPreparedToolAction(
  prepared: PreparedToolAction,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<ToolExecutionStatus> {
  const rawIds = paidImageReferenceIds(prepared.tool);
  if (["save_reference_card", "fs_list", "fs_read", "fs_grep"].includes(prepared.tool.name)) {
    const status = await prepared.definition.handler(prepared.tool, stream, ctx);
    return { ...prepared.baseStatus, ...status };
  }
  const recovery = ctx.referenceRecovery;
  function checkRecovery(ids: unknown[]): ToolExecutionStatus | undefined {
    if (recovery && prepared.definition.costsCredits && !recovery.exhausted) {
      const { knownResources } = imageReferenceRequirements(ids, ctx);
      if (
        knownResources.size < recovery.minimumImages ||
        [...recovery.knownResources].some((resource) => !knownResources.has(resource))
      )
        recovery.exhausted = recovery.cause;
    }
    if (recovery?.exhausted) {
      const error = "The correction must retain all requested image references.";
      ctx.toolResultTexts.push({
        toolCallId: prepared.tool.toolUseId,
        text: `[${prepared.tool.name}] Error: ${error}`,
      });
      return { ...prepared.baseStatus, status: "error", error, errorCode: recovery.exhausted };
    }
  }
  const confirmed = ctx.confirmedImageTarget;
  const loss = checkRecovery(rawIds);
  if (loss) return loss;
  // The generation handlers reject unknown IDs before all side effects. Preserve their first
  // correction turn when legacy cannot suspend for input.
  const rawMiss =
    !recovery &&
    (prepared.tool.name === "generate_image" || prepared.tool.name === "generate_video") &&
    resolveSelectedReferenceImages(rawIds, availableImageReferences(ctx)).unknownIds.length > 0;
  const target = rawMiss
    ? { tool: prepared.tool, candidates: undefined }
    : await prepareImageEditTarget(
        prepared.tool,
        ctx,
        confirmed?.toolCallId === prepared.tool.toolUseId ? confirmed.candidate : undefined,
      );
  if (!("tool" in target)) {
    const select = /[\u3400-\u9fff]/u.test(ctx.currentEditRequest ?? ctx.userMessage ?? "")
      ? "请在画布上选中要编辑的图片，或附上原图后重新发送。"
      : "Select the image you want to edit on the canvas or attach the original, then send the request again.";
    const error = "error" in target ? target.error : select;
    ctx.referenceRecovery = {
      cause: REFERENCE_NOT_FOUND,
      exhausted: REFERENCE_NOT_FOUND,
      minimumImages: 1,
      knownResources: new Set(),
      guidance: error,
    };
    ctx.toolResultTexts.push({ toolCallId: prepared.tool.toolUseId, text: error });
    return { ...prepared.baseStatus, status: "error", error, errorCode: REFERENCE_NOT_FOUND };
  }
  const { referenceId, preserveReferenceId } = target.tool.input;
  const selected = paidImageReferenceIds(target.tool);
  if (selected !== rawIds) {
    const resolvedLoss = checkRecovery(selected);
    if (resolvedLoss) return resolvedLoss;
  }
  ctx.imageEditBinding = target.candidates
    ? {
        toolCallId: target.tool.toolUseId,
        candidates: target.candidates,
        supportingOnly: target.supportingOnly,
      }
    : undefined;
  ctx.pendingImageQuestion = undefined;
  const status = await prepared.definition.handler(target.tool, stream, ctx);
  if (status.errorCode === "MODEL_EDIT_TARGET_CHANGED") {
    ctx.referenceRecovery = {
      cause: REFERENCE_NOT_FOUND,
      exhausted: REFERENCE_NOT_FOUND,
      knownResources: new Set(),
      minimumImages: 1,
      guidance: status.error,
    };
  }
  if (status.errorCode === REFERENCE_NOT_FOUND || status.errorCode === REFERENCE_LIMIT_EXCEEDED) {
    if (recovery) recovery.exhausted = status.errorCode;
    else
      ctx.referenceRecovery = {
        cause: status.errorCode,
        ...imageReferenceRequirements([...selected, referenceId, preserveReferenceId], ctx),
        supportingResources: imageReferenceRequirements(selected.slice(1), ctx).knownResources,
      };
  }
  return { ...prepared.baseStatus, ...status };
}

function paidImageReferenceIds(tool: ToolUseAction): unknown[] {
  if (tool.name === "decompose_image") return [tool.input.referenceId];
  return Array.isArray(tool.input.referenceIds) ? tool.input.referenceIds : [];
}

function imageReferenceRequirements(ids: unknown[], ctx: EmitActionContext) {
  const { images, unknownIds } = resolveSelectedReferenceImages(ids, availableImageReferences(ctx));
  const knownResources = new Set<string>();
  let missing = new Set(unknownIds).size;
  for (const url of images) {
    try {
      knownResources.add(mediaResourceKey(url));
    } catch {
      // Only a submit-ready resource can satisfy an image slot during a paid correction.
      missing++;
    }
  }
  return { knownResources, minimumImages: knownResources.size + missing };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isNoOpPositionAction(
  toolName: string,
  input: Record<string, unknown>,
  ctx: EmitActionContext,
): boolean {
  const shapes = ctx.canvasContext?.shapes;
  if (!shapes?.length) return false;
  let positions: unknown[] = [];
  if (toolName === "move_shape") positions = [input];
  if (toolName === "arrange_shapes" && Array.isArray(input.positions)) {
    positions = input.positions;
  }
  if (positions.length === 0) return false;

  const shapesById = new Map(
    shapes.map((shape) => [shape.id.startsWith("shape:") ? shape.id : `shape:${shape.id}`, shape]),
  );
  return positions.every((position) => {
    if (
      !isRecord(position) ||
      typeof position.shapeId !== "string" ||
      typeof position.x !== "number" ||
      typeof position.y !== "number"
    ) {
      return false;
    }
    const id = position.shapeId.startsWith("shape:")
      ? position.shapeId
      : `shape:${position.shapeId}`;
    const shape = shapesById.get(id);
    return (
      shape !== undefined &&
      position.x === shape.x &&
      position.y === shape.y &&
      (position.w === undefined || position.w === shape.w) &&
      (position.h === undefined || position.h === shape.h)
    );
  });
}

function rejectGuardedToolInput(input: {
  baseStatus: ToolStatusBase;
  tool: UntrustedToolUseCall;
  ctx: EmitActionContext;
  errorCode: string;
  correction: string;
}): PrepareToolActionResult {
  const error = `Guarded model input rejected for tool ${input.tool.name}`;
  actionLogger.warn(
    { toolName: input.tool.name, toolCallId: input.tool.toolUseId, errorCode: input.errorCode },
    error,
  );
  input.ctx.toolResultTexts.push({
    toolCallId: input.tool.toolUseId,
    text: input.correction,
  });
  return {
    success: false,
    status: {
      ...input.baseStatus,
      status: "error",
      error,
      errorCode: input.errorCode,
    },
  };
}

function getReferencedShapeIds(toolName: string, input: Record<string, unknown>): string[] {
  if (toolName === "generate_image") {
    return Array.isArray(input.supersedesShapeIds)
      ? input.supersedesShapeIds.filter((id): id is string => typeof id === "string")
      : [];
  }
  if (toolName === "select_shape") {
    return Array.isArray(input.shapeIds)
      ? input.shapeIds.filter((id): id is string => typeof id === "string")
      : [];
  }
  if (toolName === "arrange_shapes") {
    return Array.isArray(input.positions)
      ? input.positions.flatMap((position) => {
          if (!isRecord(position) || typeof position.shapeId !== "string") return [];
          return [position.shapeId];
        })
      : [];
  }
  if (!["move_shape", "update_script"].includes(toolName)) return [];
  const shapeIds = typeof input.shapeId === "string" ? [input.shapeId] : [];
  if (toolName === "move_shape" && isRecord(input.relative)) {
    const referenceShapeIds = input.relative.referenceShapeIds;
    if (Array.isArray(referenceShapeIds)) {
      shapeIds.push(...referenceShapeIds.filter((id): id is string => typeof id === "string"));
    }
  }
  return shapeIds;
}

function hasCanvasShape(canvasShapeIds: ReadonlySet<string> | undefined, shapeId: string): boolean {
  if (!canvasShapeIds) return true;
  return (
    canvasShapeIds.has(shapeId) ||
    (!shapeId.startsWith("shape:") && canvasShapeIds.has(`shape:${shapeId}`))
  );
}

function buildValidationError(
  toolName: string,
  issues: ReadonlyArray<{ code: string; path: PropertyKey[]; message: string }>,
): string {
  const details = issues
    .slice(0, 3)
    .map((issue) => {
      const path = sanitizeValidationDetail(issue.path.join(".") || "input", 80);
      const message = sanitizeValidationDetail(issue.message, 160);
      return `${path}: ${message} (${issue.code})`;
    })
    .join("; ");
  return `Invalid input for tool ${toolName}${details ? ` (${details})` : ""}`.slice(
    0,
    MAX_VALIDATION_ERROR_LENGTH,
  );
}

function sanitizeValidationDetail(value: string, maxLength: number): string {
  return value
    .replace(/[\p{Cc}<>[\]]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}
