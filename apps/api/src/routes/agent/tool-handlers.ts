import { type GenerationTaskMetadata, getVideoModelConfig } from "@repo/shared";
import { compileGenerationContext } from "../../lib/generation-context-compiler";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { resolveAgentImageRequestDefaults } from "./generation-defaults";
import { resolveAgentImageModel, resolveAgentVideoModel } from "./generation-model-preferences";
import type { AgentToolHandler, SSEStream } from "./tool-execution";

async function emitCanvasAction(
  stream: SSEStream,
  action: Record<string, unknown>,
  ctx: Parameters<AgentToolHandler>[2],
  toolCallId: string,
): Promise<void> {
  await stream.writeSSE({
    event: "action",
    data: JSON.stringify({
      ...action,
      runId: ctx.runId,
      projectId: ctx.projectId,
      toolCallId,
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
): GenerationTaskMetadata {
  return {
    ...metadata,
    agent: { runId: ctx.runId, toolCallId, toolName },
  };
}

export const handleGenerateImage: AgentToolHandler = async (tool, stream, ctx) => {
  const compiled = compileGenerationContext({
    prompt: String(tool.input.prompt || ""),
    referenceImages: ctx.referenceImages,
    brandContext: ctx.brandContext,
    moodboardContext: ctx.moodboardContext,
    referenceLimit: 14,
  });
  const model = resolveAgentImageModel(tool.input.modelId, ctx.generationOverrides);
  const aspectRatio = String(tool.input.aspectRatio || "1:1");
  const imageSize = "1K";
  const numberOfImages = Number(tool.input.numberOfImages ?? 1);
  const imageDefaults = resolveAgentImageRequestDefaults(model, aspectRatio, numberOfImages);

  try {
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
          imageSize,
          model,
          referenceImages: compiled.referenceImages,
          ...imageDefaults,
        },
        metadata: buildAgentTaskMetadata(compiled.metadata, ctx, tool.toolUseId, "generate_image"),
      },
      { idempotencyKey: `agent:${ctx.runId}:${tool.toolUseId}`, deferSubmission: true },
    );
    const taskStatus = task.status === "awaiting_submission" ? "awaiting_submission" : "queued";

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
        status: taskStatus,
        prompt: compiled.prompt,
        aspectRatio: imageDefaults.aspectRatio,
        outputCount: imageDefaults.numberOfImages,
      }),
    });

    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text:
        taskStatus === "awaiting_submission"
          ? `[generate_image] taskId=${task.id} — Image request saved and awaiting manual submission.`
          : `[generate_image] taskId=${task.id} — Generation task submitted for image.`,
    });
    return {
      status: "pending",
      taskId: task.id,
      generationTask: {
        taskId: task.id,
        mediaType: "image",
        status: taskStatus,
        prompt: compiled.prompt,
        aspectRatio: imageDefaults.aspectRatio,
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
  const model = resolveAgentVideoModel(tool.input.modelId, ctx.generationOverrides);
  const aspectRatio = String(tool.input.aspectRatio || "16:9");
  const duration = Number(tool.input.duration || 5);
  const modelConfig = getVideoModelConfig(model);
  const maxReferenceImages = modelConfig.maxReferenceImages ?? 1;
  const compiled = compileGenerationContext({
    prompt: String(tool.input.prompt || ""),
    referenceImages: ctx.referenceImages,
    brandContext: ctx.brandContext,
    moodboardContext: ctx.moodboardContext,
    referenceLimit: maxReferenceImages,
  });

  try {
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
      { idempotencyKey: `agent:${ctx.runId}:${tool.toolUseId}`, deferSubmission: true },
    );
    const taskStatus = task.status === "awaiting_submission" ? "awaiting_submission" : "queued";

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
        status: taskStatus,
        prompt: compiled.prompt,
        aspectRatio,
      }),
    });

    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text:
        taskStatus === "awaiting_submission"
          ? `[generate_video] taskId=${task.id} — Video request saved and awaiting manual submission.`
          : `[generate_video] taskId=${task.id} — Generation task submitted for video.`,
    });
    return {
      status: "pending",
      taskId: task.id,
      generationTask: {
        taskId: task.id,
        mediaType: "video",
        status: taskStatus,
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

export const handleCreateCharacter: AgentToolHandler = async (tool, stream, ctx) => {
  const name = String(tool.input.name || "");
  const compiled = compileGenerationContext({
    prompt: String(tool.input.imagePrompt || ""),
    referenceImages: ctx.referenceImages,
    brandContext: ctx.brandContext,
    moodboardContext: ctx.moodboardContext,
    referenceLimit: 14,
  });
  const model = resolveAgentImageModel(undefined, ctx.generationOverrides);
  const aspectRatio = String(tool.input.aspectRatio || "3:4");
  const imageSize = "1K";
  const imageDefaults = resolveAgentImageRequestDefaults(model, aspectRatio);

  try {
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
          imageSize: imageSize as "1K",
          model,
          referenceImages: compiled.referenceImages,
          ...imageDefaults,
        },
        metadata: buildAgentTaskMetadata(
          compiled.metadata,
          ctx,
          tool.toolUseId,
          "create_character",
        ),
      },
      { idempotencyKey: `agent:${ctx.runId}:${tool.toolUseId}`, deferSubmission: true },
    );
    const taskStatus = task.status === "awaiting_submission" ? "awaiting_submission" : "queued";

    await emitActionStatus(stream, "create_character", "创建角色", "pending", {
      taskId: task.id,
    });
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generation_task_submitted",
        taskId: task.id,
        projectId: ctx.projectId,
        mediaType: "image",
        status: taskStatus,
        prompt: compiled.prompt,
        aspectRatio: imageDefaults.aspectRatio,
        outputCount: imageDefaults.numberOfImages,
        name,
      }),
    });

    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text:
        taskStatus === "awaiting_submission"
          ? `[create_character] taskId=${task.id} — Character request "${name}" saved and awaiting manual submission.`
          : `[create_character] taskId=${task.id} — Generation task submitted for character "${name}".`,
    });
    return {
      status: "pending",
      taskId: task.id,
      generationTask: {
        taskId: task.id,
        mediaType: "image",
        status: taskStatus,
        prompt: compiled.prompt,
        aspectRatio: imageDefaults.aspectRatio,
        name,
      },
    };
  } catch (error) {
    const failure = getGenerationSubmissionFailure(
      error,
      "Failed to submit character generation task",
    );
    await emitActionStatus(stream, "create_character", "角色创建失败", "error", {
      error: failure.message,
      errorCode: failure.code,
      errorDetails: failure.details,
    });
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[create_character] Error: ${failure.message}`,
    });
    return {
      status: "error",
      error: failure.message,
      errorCode: failure.code,
      errorDetails: failure.details,
    };
  }
};

export const handleCreateScript: AgentToolHandler = async (tool, stream, ctx) => {
  await emitCanvasAction(
    stream,
    {
      _type: "create_script",
      title: String(tool.input.title || ""),
      content: String(tool.input.content || ""),
      position: tool.input.position as { x: number; y: number } | undefined,
    },
    ctx,
    tool.toolUseId,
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
  await emitCanvasAction(
    stream,
    {
      _type: "update_script",
      shapeId: String(tool.input.shapeId || ""),
      title: tool.input.title != null ? String(tool.input.title) : undefined,
      content: tool.input.content != null ? String(tool.input.content) : undefined,
      mode: ctx.updateScriptMode ?? (tool.input.mode === "append" ? "append" : undefined),
    },
    ctx,
    tool.toolUseId,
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
    tool.toolUseId,
  );
  await emitActionStatus(stream, "move_shape", "移动元素", "dispatched");
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `Dispatched move for shape ${tool.input.shapeId} to (${tool.input.x}, ${tool.input.y})`,
  });
  return { status: "dispatched" };
};

export const handleDeleteShape: AgentToolHandler = async (tool, stream, ctx) => {
  await emitCanvasAction(
    stream,
    {
      _type: "delete_shape",
      shapeId: String(tool.input.shapeId || ""),
    },
    ctx,
    tool.toolUseId,
  );
  await emitActionStatus(stream, "delete_shape", "删除元素", "dispatched");
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `Dispatched deletion of shape ${tool.input.shapeId} to the canvas client`,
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
    tool.toolUseId,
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
      positions: (tool.input.positions as unknown[]) || [],
    },
    ctx,
    tool.toolUseId,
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
