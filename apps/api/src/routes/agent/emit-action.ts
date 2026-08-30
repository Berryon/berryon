import { appLogger } from "../../lib/logger";
import {
  buildArtifactIntentCorrection,
  buildCommittedConstraintCorrection,
  buildDefinitionArtifactCorrection,
  buildExactListCorrection,
  buildGenerationIdentityContinuityCorrection,
  buildGenerationProvenanceCorrection,
  detectCommittedConstraintViolation,
  detectDefinitionArtifactViolation,
  detectExactListViolation,
  detectGenerationArtifactIntentViolation,
  detectGenerationIdentityContinuityViolation,
  detectGenerationProvenanceViolation,
  extractCommittedConstraintAnchors,
  extractCommittedIdentityAnchors,
  groundGenerationIdentityContinuity,
} from "./protocol-guard";
import { resolveRelativeMoveInput } from "./relative-placement";
import { shouldPreserveArrangeShapeSizes } from "./required-tool-intent";
import type {
  AgentToolHandler,
  EmitActionContext,
  SSEStream,
  ToolExecutionStatus,
} from "./tool-execution";
import { type AgentRuntimeToolDefinition, getAgentToolDefinition } from "./tool-registry";
import type { ToolUseAction, UntrustedToolUseCall } from "./tool-result";

export type {
  EmitActionContext,
  GenerationOverrides,
  SSEStream,
  ToolExecutionStatus,
} from "./tool-execution";

const actionLogger = appLogger.child({ component: "agent-emit-action" });
const MAX_VALIDATION_ERROR_LENGTH = 500;
const MODEL_TOOL_INPUT_INVALID = "MODEL_TOOL_INPUT_INVALID";
const MODEL_CANVAS_SHAPE_NOT_FOUND = "MODEL_CANVAS_SHAPE_NOT_FOUND";
const MODEL_CANVAS_ACTION_NO_OP = "MODEL_CANVAS_ACTION_NO_OP";
const MODEL_CANVAS_RELATION_INVALID = "MODEL_CANVAS_RELATION_INVALID";
const MODEL_SUPERSEDED_SHAPE = "MODEL_SUPERSEDED_SHAPE";
const MODEL_CANVAS_SCOPE_VIOLATION = "MODEL_CANVAS_SCOPE_VIOLATION";
const MODEL_EXACT_LIST_INVALID = "MODEL_EXACT_LIST_INVALID";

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
      ? [{ code: "invalid_type", path: [] }]
      : parsedInput.error.issues.map((issue) => ({ code: issue.code, path: issue.path }));
    const error = buildValidationError(tool.name, issues);
    actionLogger.warn(
      { toolName: tool.name, toolCallId: tool.toolUseId, issues },
      "rejected invalid model tool input",
    );
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[System correction: The previous ${tool.name} input was invalid. Retry the same tool with schema-valid values. Do not mention this implementation error to the user.]`,
    });
    return {
      success: false,
      status: { ...baseStatus, status: "error", error, errorCode: MODEL_TOOL_INPUT_INVALID },
    };
  }

  let trustedInput = parsedInput.data;
  if (enforceProtocolGuards) {
    const trustedUserText = ctx.trustedUserText ?? ctx.userMessage ?? "";
    const modelToolCall = [{ toolName: tool.name, args: trustedInput }];
    const definitionViolation = detectDefinitionArtifactViolation(modelToolCall, trustedUserText);
    if (definitionViolation) {
      return rejectGuardedToolInput({
        baseStatus,
        tool,
        ctx,
        errorCode: "MODEL_ARTIFACT_DEFINITION_INVALID",
        correction: buildDefinitionArtifactCorrection(definitionViolation),
      });
    }
    const constraintViolation = detectCommittedConstraintViolation(
      modelToolCall,
      trustedUserText,
      extractCommittedConstraintAnchors(ctx.canvasContext),
    );
    if (constraintViolation) {
      return rejectGuardedToolInput({
        baseStatus,
        tool,
        ctx,
        errorCode: "MODEL_COMMITTED_CONSTRAINT_INVALID",
        correction: buildCommittedConstraintCorrection(constraintViolation),
      });
    }
    const exactListViolation = detectExactListViolation(modelToolCall, trustedUserText);
    if (exactListViolation) {
      return rejectGuardedToolInput({
        baseStatus,
        tool,
        ctx,
        errorCode: MODEL_EXACT_LIST_INVALID,
        correction: buildExactListCorrection(),
      });
    }
    const provenanceViolation = detectGenerationProvenanceViolation(modelToolCall, trustedUserText);
    if (provenanceViolation) {
      return rejectGuardedToolInput({
        baseStatus,
        tool,
        ctx,
        errorCode: "MODEL_UNSUPPORTED_PROVENANCE",
        correction: buildGenerationProvenanceCorrection(),
      });
    }
    const artifactViolation = detectGenerationArtifactIntentViolation(modelToolCall);
    if (artifactViolation) {
      if (artifactViolation === "AMBIGUOUS_ARTIFACT_INTENT") {
        ctx.clearRequiredTool?.("generate_image");
      }
      return rejectGuardedToolInput({
        baseStatus,
        tool,
        ctx,
        errorCode: "MODEL_ARTIFACT_INTENT_INVALID",
        correction: buildArtifactIntentCorrection(artifactViolation),
      });
    }
    trustedInput = groundGenerationIdentityContinuity(
      tool.name,
      trustedInput,
      trustedUserText,
      ctx.canvasContext,
    );
    modelToolCall[0].args = trustedInput;
    const identityViolation = detectGenerationIdentityContinuityViolation(
      modelToolCall,
      trustedUserText,
      extractCommittedIdentityAnchors(ctx.canvasContext),
    );
    if (identityViolation) {
      return rejectGuardedToolInput({
        baseStatus,
        tool,
        ctx,
        errorCode: "MODEL_COMMITTED_IDENTITY_INVALID",
        correction: buildGenerationIdentityContinuityCorrection(identityViolation),
      });
    }
  }

  const supersededShapeCount = countSupersededArrangeTargets(tool.name, trustedInput, ctx);
  if (supersededShapeCount > 0) {
    const error = `Superseded canvas shapes are not allowed for tool ${tool.name}`;
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[System correction: The previous ${tool.name} input included ${supersededShapeCount} superseded shape(s). Omit them from positions and retry. Set includeSuperseded true only when the current user explicitly asked to show history, iterations, or comparisons.]`,
    });
    return {
      success: false,
      status: {
        ...baseStatus,
        status: "error",
        error,
        errorCode: MODEL_SUPERSEDED_SHAPE,
        errorDetails: { supersededShapeCount },
      },
    };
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

  const invariantInput = applyUserToolInvariants(tool.name, trustedInput, ctx);
  const guardedInput =
    tool.name === "move_shape"
      ? resolveRelativeMoveInput(invariantInput, ctx.canvasContext?.shapes)
      : invariantInput;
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
  if (isNoOpPositionAction(tool.name, guardedInput, ctx)) {
    return rejectGuardedToolInput({
      baseStatus,
      tool,
      ctx,
      errorCode: MODEL_CANVAS_ACTION_NO_OP,
      correction: `[System correction: The previous ${tool.name} input would not move or resize any shape. Make the smallest real position change that resolves the user-approved issue, or answer truthfully that no conforming change is needed. Do not claim the canvas was updated.]`,
    });
  }
  const scopeCorrection = applyExclusiveCanvasScope(tool.name, guardedInput, ctx);
  if (scopeCorrection) {
    return rejectGuardedToolInput({
      baseStatus,
      tool,
      ctx,
      errorCode: MODEL_CANVAS_SCOPE_VIOLATION,
      correction: scopeCorrection,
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
  const status = await prepared.definition.handler(prepared.tool, stream, ctx);
  return { ...prepared.baseStatus, ...status };
}

function applyExclusiveCanvasScope(
  toolName: string,
  input: Record<string, unknown>,
  ctx: EmitActionContext,
): string | undefined {
  if (!ctx.exclusiveToolName) return undefined;
  const definition = getAgentToolDefinition(toolName);
  if (definition?.mutatesCanvas && toolName !== ctx.exclusiveToolName) {
    return `[System correction: This request authorizes only ${ctx.exclusiveToolName} as a canvas mutation. Use read_canvas to verify the result and retry ${ctx.exclusiveToolName} if needed. Do not mutate unrelated shapes.]`;
  }
  if (toolName !== "move_shape" || typeof input.shapeId !== "string") return undefined;
  const shapeId = normalizeShapeId(input.shapeId);
  if (ctx.exclusiveShapeId && ctx.exclusiveShapeId !== shapeId) {
    return `[System correction: This localized correction is already scoped to ${ctx.exclusiveShapeId}. Retry move_shape on that same shape only, or finish truthfully without another mutation. Do not move unrelated shapes.]`;
  }
  ctx.exclusiveShapeId = shapeId;
  return undefined;
}

function normalizeShapeId(shapeId: string) {
  return shapeId.startsWith("shape:") ? shapeId : `shape:${shapeId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function applyUserToolInvariants(
  toolName: string,
  input: Record<string, unknown>,
  ctx: EmitActionContext,
): Record<string, unknown> {
  if (
    toolName !== "arrange_shapes" ||
    !shouldPreserveArrangeShapeSizes(ctx.userMessage ?? "") ||
    !Array.isArray(input.positions)
  ) {
    return input;
  }
  return {
    ...input,
    positions: input.positions.map((position) => {
      if (!isRecord(position)) return position;
      const { w: _width, h: _height, ...unchangedSizePosition } = position;
      return unchangedSizePosition;
    }),
  };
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
  if (!["move_shape", "delete_shape", "update_script"].includes(toolName)) return [];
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

function countSupersededArrangeTargets(
  toolName: string,
  input: Record<string, unknown>,
  ctx: EmitActionContext,
): number {
  if (
    toolName !== "arrange_shapes" ||
    !ctx.enableCanvasHarness ||
    input.includeSuperseded === true ||
    !Array.isArray(input.positions)
  ) {
    return 0;
  }
  const supersededIds = new Set(
    ctx.canvasContext?.shapes
      .filter((shape) => typeof shape.props?.supersededByShapeId === "string")
      .map((shape) => shape.id) ?? [],
  );
  return input.positions.filter((position) => {
    if (!isRecord(position) || typeof position.shapeId !== "string") return false;
    const id = position.shapeId.startsWith("shape:")
      ? position.shapeId
      : `shape:${position.shapeId}`;
    return supersededIds.has(id);
  }).length;
}

function buildValidationError(
  toolName: string,
  issues: ReadonlyArray<{ code: string; path: Array<string | number> }>,
): string {
  const details = issues
    .slice(0, 3)
    .map((issue) => `${issue.path.join(".") || "input"}: ${issue.code}`)
    .join("; ");
  return `Invalid input for tool ${toolName}${details ? ` (${details})` : ""}`.slice(
    0,
    MAX_VALIDATION_ERROR_LENGTH,
  );
}
