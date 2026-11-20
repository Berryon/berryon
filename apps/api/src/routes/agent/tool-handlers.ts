import { randomUUID } from "node:crypto";
import {
  aiModelSchema,
  ERROR_CODES,
  type GenerationTaskMetadata,
  getImageModelConfig,
  getVideoModelConfig,
} from "@repo/shared";
import { compileGenerationContext } from "../../lib/generation-context-compiler";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { resolveAgentImageModel, resolveAgentVideoModel } from "./generation-model-preferences";
import { resolveAgentImageParameters } from "./generation-parameters";
import { verifyImageEditBeforeSubmit } from "./image-edit-target";
import {
  getReferenceImageSizing,
  readAgentReferenceDimensions,
  resolveImageReference,
  resolveReferenceImageSize,
} from "./image-reference-sizing";
import { availableImageReferences, resolveSelectedReferenceImages } from "./prompt-messages";
import { recordAgentSkillUsage } from "./skill-history";
import { getProductSkillDefinition } from "./skill-registry";
import type { AgentToolHandler, SSEStream } from "./tool-execution";

async function emitCanvasAction(
  stream: SSEStream,
  action: Record<string, unknown>,
  ctx: Parameters<AgentToolHandler>[2],
  tool: Parameters<AgentToolHandler>[0],
): Promise<void> {
  await ctx.beforeCanvasActionDispatch?.(tool);
  await stream.writeSSE({
    event: "action",
    data: JSON.stringify({
      ...action,
      runId: ctx.runId,
      projectId: ctx.projectId,
      toolCallId: tool.toolUseId,
    }),
  });
}

async function emitActionStatus(
  stream: SSEStream,
  type: string,
  label: string,
  status: "pending" | "dispatched" | "success" | "error",
  options?: {
    error?: string;
    errorCode?: string;
    errorDetails?: Record<string, unknown>;
    taskId?: string;
  },
): Promise<void> {
  await stream.writeSSE({
    event: "action_status",
    data: JSON.stringify({ type, label, status, ...options }),
  });
}

function buildAgentTaskMetadata(
  metadata: GenerationTaskMetadata | undefined,
  ctx: Parameters<AgentToolHandler>[2],
  toolCallId: string,
  toolName: string,
  artifact?: GenerationTaskMetadata["agentArtifact"],
): GenerationTaskMetadata {
  return {
    ...metadata,
    agent: { runId: ctx.runId, toolCallId, toolName },
    ...(artifact ? { agentArtifact: artifact } : {}),
  };
}

async function requireAgentGenerationClearance(
  tool: Parameters<AgentToolHandler>[0],
  stream: SSEStream,
  ctx: Parameters<AgentToolHandler>[2],
  label: string,
) {
  if (!ctx.ensureGenerationClearance) return null;

  const allowed = await ctx.ensureGenerationClearance(() =>
    stream.writeSSE({
      event: "generation_clearance_required",
      data: JSON.stringify({ toolName: tool.name }),
    }),
  );
  if (allowed) return null;

  const error = "Generation verification timed out";
  await emitActionStatus(stream, tool.name, label, "error", {
    error,
    errorCode: ERROR_CODES.GENERATION_CLEARANCE_REQUIRED,
  });
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `[${tool.name}] Error: ${error}`,
  });
  return {
    status: "error" as const,
    error,
    errorCode: ERROR_CODES.GENERATION_CLEARANCE_REQUIRED,
  };
}

function assertReferenceLimit(count: number, limit: number, modelName: string) {
  if (count > limit) {
    throw new GenerationTaskSubmissionError(
      `Model ${modelName} supports at most ${limit} reference images`,
      400,
      "MODEL_REFERENCE_LIMIT_EXCEEDED",
    );
  }
}

export const handleGenerateImage: AgentToolHandler = async (tool, stream, ctx) => {
  const selectedReferences = resolveSelectedReferenceImages(
    tool.input.referenceIds,
    availableImageReferences(ctx),
  );
  if (selectedReferences.unknownIds.length > 0) {
    return rejectUnknownReferences(
      tool,
      stream,
      ctx,
      selectedReferences.unknownIds,
      "图片生成失败",
    );
  }
  const effectId = tool.input.effectSkillId ?? ctx.selectedSkill?.id;
  let effect = ctx.selectedSkill;
  if (!effect && typeof effectId === "string") {
    effect = getProductSkillDefinition(effectId);
  }
  if (effectId !== undefined && (!effect || effect.id !== effectId)) {
    const error = "Choose a valid effect Skill before generating.";
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[generate_image] Error: ${error}`,
    });
    return { status: "error", error, errorCode: "INVALID_EFFECT_SKILL_INPUT" };
  }
  const clearanceError = await requireAgentGenerationClearance(tool, stream, ctx, "图片生成失败");
  if (clearanceError) return clearanceError;

  try {
    const preserveReference =
      tool.input.preserveReferenceId === undefined
        ? undefined
        : resolveImageReference(tool.input.preserveReferenceId, ctx);
    if (
      preserveReference &&
      (!Array.isArray(tool.input.referenceIds) ||
        !tool.input.referenceIds.includes(preserveReference.id))
    ) {
      throw new GenerationTaskSubmissionError(
        "Include preserveReferenceId in referenceIds before preserving its framing.",
        400,
        "MODEL_REFERENCE_NOT_FOUND",
      );
    }
    let prompt = String(tool.input.prompt || "");
    if (effect) {
      if (!ctx.selectedSkill) await recordAgentSkillUsage(ctx.runId, ctx.userId, effect);
      const refinement = prompt ? `\n\nUser refinements (preserve the effect): ${prompt}` : "";
      const inputMode = selectedReferences.images.length
        ? ""
        : "Create a new image from the user description, without a reference image. The style recipe below was written for photo transformation: in this text-to-image mode, treat all mentions of an uploaded photo, source, or reference as the scene to create, and apply its visual style constraints. Do not ask for or invent an input image. If no subject is specified, choose one concrete scene that demonstrates the style.\n\n";
      prompt = inputMode + effect.recipe.prompt + refinement;
    }
    const model = effect
      ? aiModelSchema.parse(effect.recipe.model)
      : resolveAgentImageModel(tool.input.modelId, ctx.generationOverrides);
    const modelConfig = getImageModelConfig(model);
    if (
      modelConfig.preservesReferenceDimensions &&
      preserveReference &&
      Array.isArray(tool.input.referenceIds) &&
      tool.input.referenceIds[0] !== preserveReference.id
    ) {
      throw new GenerationTaskSubmissionError(
        "Place preserveReferenceId first in referenceIds: it is the edit source; the others are supporting references.",
        400,
        "MODEL_REFERENCE_ORDER_INVALID",
      );
    }
    // Preserve Seedream references for shared validation after the idempotent replay lookup.
    const referenceLimit = model === "seedream-5-pro" ? 14 : (modelConfig.maxReferenceImages ?? 14);
    assertReferenceLimit(selectedReferences.images.length, referenceLimit, modelConfig.name);
    const compiled = compileGenerationContext({
      model,
      prompt,
      referenceImages: selectedReferences.images,
      brandContext: effect ? undefined : ctx.brandContext,
      moodboardContext: effect ? undefined : ctx.moodboardContext,
      referenceLimit,
    });
    const effectAspectRatio = effect?.recipe.aspectRatio;
    const hasExplicitDimensions = tool.input.width !== undefined || tool.input.height !== undefined;
    const defaultAspectRatio =
      effectAspectRatio === "auto" &&
      (selectedReferences.images.length === 0 || hasExplicitDimensions)
        ? "1:1"
        : effectAspectRatio;
    let sizingInput = {
      ...tool.input,
      aspectRatio: tool.input.aspectRatio ?? defaultAspectRatio ?? "1:1",
    };
    const hasExplicitFraming = hasExplicitDimensions || tool.input.aspectRatio !== undefined;
    if (preserveReference && !hasExplicitFraming) {
      const imageSize = resolveReferenceImageSize(model, tool.input.imageSize);
      const source = await readAgentReferenceDimensions(preserveReference, ctx);
      sizingInput = {
        ...sizingInput,
        ...getReferenceImageSizing(model, imageSize, source).suggestedParameters,
      };
    }
    const imageDefaults = resolveAgentImageParameters(model, sizingInput);
    const displayAspectRatio =
      imageDefaults.width && imageDefaults.height
        ? `${imageDefaults.width}:${imageDefaults.height}`
        : imageDefaults.aspectRatio;
    const artifactIntent =
      typeof tool.input.artifactIntent === "string" ? tool.input.artifactIntent : undefined;
    const supersedesShapeIds = Array.isArray(tool.input.supersedesShapeIds)
      ? tool.input.supersedesShapeIds.filter((id): id is string => typeof id === "string")
      : [];
    const artifact =
      artifactIntent || supersedesShapeIds.length > 0
        ? { ...(artifactIntent ? { intent: artifactIntent } : {}), supersedesShapeIds }
        : undefined;

    await verifyImageEditBeforeSubmit(tool, ctx);
    ctx.abortSignal?.throwIfAborted();
    const task = await submitGenerationTask(
      {
        type: "image_generate",
        userId: ctx.userId,
        projectId: ctx.projectId,
        aiService: ctx.aiService,
        source: "agent",
        request: {
          projectId: ctx.projectId,
          prompt: compiled.prompt,
          model,
          referenceImages: compiled.referenceImages,
          ...imageDefaults,
        },
        metadata: buildAgentTaskMetadata(
          compiled.metadata,
          ctx,
          tool.toolUseId,
          "generate_image",
          artifact,
        ),
      },
      { idempotencyKey: `agent:${ctx.runId}:${tool.toolUseId}` },
    );

    await emitActionStatus(stream, "generate_image", "生成图片", "pending", {
      taskId: task.id,
    });
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generation_task_submitted",
        taskId: task.id,
        projectId: ctx.projectId,
        mediaType: "image",
        status: task.status,
        prompt: compiled.prompt,
        aspectRatio: displayAspectRatio,
        outputCount: imageDefaults.numberOfImages,
        artifactIntent,
        supersedesShapeIds,
      }),
    });

    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[generate_image] taskId=${task.id} — Generation task submitted for image.`,
    });
    return {
      status: "pending",
      taskId: task.id,
      generationTask: {
        taskId: task.id,
        mediaType: "image",
        status: task.status,
        prompt: compiled.prompt,
        aspectRatio: displayAspectRatio,
      },
    };
  } catch (error) {
    const failure = getGenerationSubmissionFailure(error, "Failed to submit image generation task");
    await emitActionStatus(stream, "generate_image", "图片生成失败", "error", {
      error: failure.message,
      errorCode: failure.code,
      errorDetails: failure.details,
    });
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[generate_image] Error: ${failure.message}`,
    });
    return {
      status: "error",
      error: failure.message,
      errorCode: failure.code,
      errorDetails: failure.details,
    };
  }
};

export const handleGenerateVideo: AgentToolHandler = async (tool, stream, ctx) => {
  const selectedReferences = resolveSelectedReferenceImages(
    tool.input.referenceIds,
    availableImageReferences(ctx),
  );
  if (selectedReferences.unknownIds.length > 0) {
    return rejectUnknownReferences(
      tool,
      stream,
      ctx,
      selectedReferences.unknownIds,
      "视频生成失败",
    );
  }
  const clearanceError = await requireAgentGenerationClearance(tool, stream, ctx, "视频生成失败");
  if (clearanceError) return clearanceError;

  try {
    const model = resolveAgentVideoModel(tool.input.modelId, ctx.generationOverrides);
    const aspectRatio = String(tool.input.aspectRatio || "16:9");
    const modelConfig = getVideoModelConfig(model);
    const defaultDuration = modelConfig.supportedDurations.includes(5)
      ? 5
      : Math.min(...modelConfig.supportedDurations);
    const duration = Number(tool.input.duration ?? defaultDuration);
    const maxReferenceImages = modelConfig.maxReferenceImages ?? 1;
    assertReferenceLimit(selectedReferences.images.length, maxReferenceImages, modelConfig.name);
    const compiled = compileGenerationContext({
      prompt: String(tool.input.prompt || ""),
      referenceImages: selectedReferences.images,
      brandContext: ctx.brandContext,
      moodboardContext: ctx.moodboardContext,
      referenceLimit: maxReferenceImages,
    });

    await verifyImageEditBeforeSubmit(tool, ctx);
    ctx.abortSignal?.throwIfAborted();
    const task = await submitGenerationTask(
      {
        type: "video_generate",
        userId: ctx.userId,
        projectId: ctx.projectId,
        aiService: ctx.aiService,
        source: "agent",
        request: {
          projectId: ctx.projectId,
          prompt: compiled.prompt,
          aspectRatio: aspectRatio as "16:9",
          model,
          duration,
          referenceImages: compiled.referenceImages,
        },
        metadata: buildAgentTaskMetadata(compiled.metadata, ctx, tool.toolUseId, "generate_video"),
      },
      { idempotencyKey: `agent:${ctx.runId}:${tool.toolUseId}` },
    );

    await emitActionStatus(stream, "generate_video", "生成视频", "pending", {
      taskId: task.id,
    });
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generation_task_submitted",
        taskId: task.id,
        projectId: ctx.projectId,
        mediaType: "video",
        status: task.status,
        prompt: compiled.prompt,
        aspectRatio,
      }),
    });

    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[generate_video] taskId=${task.id} — Generation task submitted for video.`,
    });
    return {
      status: "pending",
      taskId: task.id,
      generationTask: {
        taskId: task.id,
        mediaType: "video",
        status: task.status,
        prompt: compiled.prompt,
        aspectRatio,
      },
    };
  } catch (error) {
    const failure = getGenerationSubmissionFailure(error, "Failed to submit video generation task");
    await emitActionStatus(stream, "generate_video", "视频生成失败", "error", {
      error: failure.message,
      errorCode: failure.code,
      errorDetails: failure.details,
    });
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[generate_video] Error: ${failure.message}`,
    });
    return {
      status: "error",
      error: failure.message,
      errorCode: failure.code,
      errorDetails: failure.details,
    };
  }
};

async function rejectUnknownReferences(
  tool: Parameters<AgentToolHandler>[0],
  stream: SSEStream,
  ctx: Parameters<AgentToolHandler>[2],
  unknownReferenceIds: string[],
  label: string,
) {
  const message = "One or more reference IDs are unavailable for this project";
  await emitActionStatus(stream, tool.name, label, "error", {
    error: message,
    errorCode: "MODEL_REFERENCE_NOT_FOUND",
    errorDetails: { unknownReferenceIds },
  });
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `[${tool.name}] Error: ${message}. Use the intended image’s exact catalog or current canvas shape ID. If unavailable, ask the user to select or attach the image before continuing the edit.`,
  });
  return {
    status: "error" as const,
    error: message,
    errorCode: "MODEL_REFERENCE_NOT_FOUND",
    errorDetails: { unknownReferenceIds },
  };
}

export const handleCreateScript: AgentToolHandler = async (tool, stream, ctx) => {
  const shapeId = `shape:${randomUUID()}`;
  await emitCanvasAction(
    stream,
    {
      _type: "create_script",
      shapeId,
      title: String(tool.input.title || ""),
      content: String(tool.input.content || ""),
      primaryArtifact:
        typeof tool.input.primaryArtifact === "string" ? tool.input.primaryArtifact : undefined,
      committedIdentity:
        typeof tool.input.committedIdentity === "string" ? tool.input.committedIdentity : undefined,
      committedConstraints:
        tool.input.committedConstraints &&
        typeof tool.input.committedConstraints === "object" &&
        !Array.isArray(tool.input.committedConstraints)
          ? tool.input.committedConstraints
          : undefined,
      position: tool.input.position as { x: number; y: number } | undefined,
    },
    ctx,
    tool,
  );
  await emitActionStatus(
    stream,
    "create_script",
    `创建脚本「${tool.input.title || "未命名"}」`,
    "dispatched",
  );
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `Dispatched script creation "${tool.input.title || "untitled"}" to the canvas client`,
  });
  return { status: "dispatched" };
};

export const handleUpdateScript: AgentToolHandler = async (tool, stream, ctx) => {
  const append = tool.input.mode === "append";
  await emitCanvasAction(
    stream,
    {
      _type: "update_script",
      shapeId: String(tool.input.shapeId || ""),
      title: !append && tool.input.title != null ? String(tool.input.title) : undefined,
      content: tool.input.content != null ? String(tool.input.content) : undefined,
      mode: append ? "append" : undefined,
      committedIdentity:
        typeof tool.input.committedIdentity === "string" ? tool.input.committedIdentity : undefined,
      committedConstraints:
        tool.input.committedConstraints &&
        typeof tool.input.committedConstraints === "object" &&
        !Array.isArray(tool.input.committedConstraints)
          ? tool.input.committedConstraints
          : undefined,
    },
    ctx,
    tool,
  );
  await emitActionStatus(stream, "update_script", "更新脚本", "dispatched");
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `Dispatched script update for shape ${tool.input.shapeId} to the canvas client`,
  });
  return { status: "dispatched" };
};

export const handleMoveShape: AgentToolHandler = async (tool, stream, ctx) => {
  await emitCanvasAction(
    stream,
    {
      _type: "move_shape",
      shapeId: String(tool.input.shapeId || ""),
      x: Number(tool.input.x ?? 0),
      y: Number(tool.input.y ?? 0),
    },
    ctx,
    tool,
  );
  await emitActionStatus(stream, "move_shape", "移动元素", "dispatched");
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `Dispatched move for shape ${tool.input.shapeId} to (${tool.input.x}, ${tool.input.y})`,
  });
  return { status: "dispatched" };
};

export const handleSelectShape: AgentToolHandler = async (tool, stream, ctx) => {
  await emitCanvasAction(
    stream,
    {
      _type: "select_shape",
      shapeIds: (tool.input.shapeIds as string[]) || [],
    },
    ctx,
    tool,
  );
  await emitActionStatus(stream, "select_shape", "选中元素", "dispatched");
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `Dispatched selection of shapes: ${((tool.input.shapeIds as string[]) || []).join(", ")}`,
  });
  return { status: "dispatched" };
};

export const handleArrangeShapes: AgentToolHandler = async (tool, stream, ctx) => {
  await emitCanvasAction(
    stream,
    {
      _type: "arrange_shapes",
      layout: String(tool.input.layout || "grid"),
      gap: tool.input.gap != null ? Number(tool.input.gap) : undefined,
      fitContent: true,
      positions: (tool.input.positions as unknown[]) || [],
    },
    ctx,
    tool,
  );
  await emitActionStatus(
    stream,
    "arrange_shapes",
    `排列 ${((tool.input.positions as unknown[]) || []).length} 个元素`,
    "dispatched",
  );
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `Dispatched ${tool.input.layout} arrangement for ${((tool.input.positions as unknown[]) || []).length} shapes to the canvas client`,
  });
  return { status: "dispatched" };
};

function getGenerationSubmissionFailure(error: unknown, fallback: string) {
  if (error instanceof GenerationTaskSubmissionError) {
    return { message: error.message, code: error.code, details: error.details };
  }
  return {
    message: error instanceof Error ? error.message : fallback,
    code: undefined,
    details: undefined,
  };
}
