/**
 * Emit Action via SSE
 * Routes all actions through tool_use. Emits canvas actions and action status updates.
 * Generation actions submit tasks to the async queue via submitGenerationTask().
 */

import {
  type AIModel,
  type BrandContext,
  type VideoModel,
  getVideoModelConfig,
} from "@repo/shared";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import type { IAIService } from "../../services/types";
import { DEFAULT_MODEL, DEFAULT_VIDEO_MODEL } from "../ai-images/helpers";
import type { ToolUseAction } from "./tool-result";

export interface GenerationOverrides {
  imageModelId?: string;
  videoModelId?: string;
}

export interface EmitActionContext {
  aiService: IAIService;
  userId: string;
  projectId: string;
  extraMessageTexts: string[];
  generationOverrides?: GenerationOverrides;
  brandContext?: BrandContext;
}

type SSEStream = {
  writeSSE: (event: { event: string; data: string }) => Promise<void>;
};

/** Emit a canvas action via SSE (frontend executes immediately) */
async function emitCanvasAction(stream: SSEStream, action: Record<string, unknown>): Promise<void> {
  await stream.writeSSE({
    event: "action",
    data: JSON.stringify(action),
  });
}

/** Emit an action status update via SSE (frontend renders as status card) */
async function emitActionStatus(
  stream: SSEStream,
  type: string,
  label: string,
  status: "pending" | "success" | "error",
  options?: { error?: string; taskId?: string },
): Promise<void> {
  await stream.writeSSE({
    event: "action_status",
    data: JSON.stringify({ type, label, status, error: options?.error, taskId: options?.taskId }),
  });
}

/**
 * Emit a tool_use action via SSE.
 * Routes canvas actions to the frontend, generation actions to the async task queue.
 */
export async function emitToolAction(
  tool: ToolUseAction,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<void> {
  switch (tool.name) {
    // --- Generation actions (submitted to async task queue) ---
    case "generate_image":
      await handleGenerateImage(tool.input, stream, ctx);
      break;
    case "generate_video":
      await handleGenerateVideo(tool.input, stream, ctx);
      break;
    case "create_character":
      await handleCreateCharacter(tool.input, stream, ctx);
      break;
    // --- Canvas actions (frontend-executed) ---
    case "create_script":
      await emitCanvasAction(stream, {
        _type: "create_script",
        title: String(tool.input.title || ""),
        content: String(tool.input.content || ""),
        position: tool.input.position as { x: number; y: number } | undefined,
      });
      await emitActionStatus(
        stream,
        "create_script",
        `创建脚本「${tool.input.title || "未命名"}」`,
        "success",
      );
      ctx.extraMessageTexts.push(`Created script "${tool.input.title || "untitled"}"`);
      break;

    case "update_script":
      await emitCanvasAction(stream, {
        _type: "update_script",
        shapeId: String(tool.input.shapeId || ""),
        title: tool.input.title != null ? String(tool.input.title) : undefined,
        content: tool.input.content != null ? String(tool.input.content) : undefined,
      });
      await emitActionStatus(stream, "update_script", "更新脚本", "success");
      ctx.extraMessageTexts.push(`Updated script (shape: ${tool.input.shapeId})`);
      break;

    case "move_shape":
      await emitCanvasAction(stream, {
        _type: "move_shape",
        shapeId: String(tool.input.shapeId || ""),
        x: Number(tool.input.x ?? 0),
        y: Number(tool.input.y ?? 0),
      });
      await emitActionStatus(stream, "move_shape", "移动元素", "success");
      ctx.extraMessageTexts.push(
        `Moved shape ${tool.input.shapeId} to (${tool.input.x}, ${tool.input.y})`,
      );
      break;

    case "delete_shape":
      await emitCanvasAction(stream, {
        _type: "delete_shape",
        shapeId: String(tool.input.shapeId || ""),
      });
      await emitActionStatus(stream, "delete_shape", "删除元素", "success");
      ctx.extraMessageTexts.push(`Deleted shape ${tool.input.shapeId}`);
      break;

    case "select_shape":
      await emitCanvasAction(stream, {
        _type: "select_shape",
        shapeIds: (tool.input.shapeIds as string[]) || [],
      });
      await emitActionStatus(stream, "select_shape", "选中元素", "success");
      ctx.extraMessageTexts.push(
        `Selected shapes: ${((tool.input.shapeIds as string[]) || []).join(", ")}`,
      );
      break;

    case "arrange_shapes":
      await emitCanvasAction(stream, {
        _type: "arrange_shapes",
        layout: String(tool.input.layout || "grid"),
        gap: tool.input.gap != null ? Number(tool.input.gap) : undefined,
        positions: (tool.input.positions as unknown[]) || [],
      });
      await emitActionStatus(
        stream,
        "arrange_shapes",
        `排列 ${((tool.input.positions as unknown[]) || []).length} 个元素`,
        "success",
      );
      ctx.extraMessageTexts.push(
        `Arranged ${((tool.input.positions as unknown[]) || []).length} shapes in ${tool.input.layout} layout`,
      );
      break;

    default:
      console.warn("[Agent] Unknown tool:", tool.name);
  }
}

async function handleGenerateImage(
  input: Record<string, unknown>,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<void> {
  const prompt = mergeBrandPromptPrefix(String(input.prompt || ""), ctx.brandContext);
  const model = (ctx.generationOverrides?.imageModelId ?? DEFAULT_MODEL) as AIModel;
  const aspectRatio = String(input.aspectRatio || "1:1");
  const imageSize = "1K";
  const referenceImages = getBrandReferenceImages(ctx.brandContext, 14);

  try {
    const task = await submitGenerationTask({
      type: "image_generate",
      userId: ctx.userId,
      projectId: ctx.projectId,
      aiService: ctx.aiService,
      source: "agent",
      request: {
        projectId: ctx.projectId,
        prompt,
        aspectRatio: aspectRatio as "1:1",
        imageSize,
        model,
        numberOfImages: 1, // Agent generates one image per tool call
        referenceImages,
      },
    });

    // Emit pending status with taskId for frontend status card tracking
    await emitActionStatus(stream, "generate_image", "生成图片", "pending", {
      taskId: task.id,
    });

    // Emit generation_task_submitted event for frontend to create placeholder
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generation_task_submitted",
        taskId: task.id,
        projectId: ctx.projectId,
        mediaType: "image",
        prompt,
        aspectRatio,
      }),
    });

    ctx.extraMessageTexts.push(
      `[generate_image] taskId=${task.id} — Generation task submitted for image.`,
    );
  } catch (error) {
    const errorMessage =
      error instanceof GenerationTaskSubmissionError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Failed to submit image generation task";

    await emitActionStatus(stream, "generate_image", "图片生成失败", "error", {
      error: errorMessage,
    });
    ctx.extraMessageTexts.push(`[generate_image] Error: ${errorMessage}`);
  }
}

async function handleGenerateVideo(
  input: Record<string, unknown>,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<void> {
  const prompt = mergeBrandPromptPrefix(String(input.prompt || ""), ctx.brandContext);
  const model = (ctx.generationOverrides?.videoModelId ?? DEFAULT_VIDEO_MODEL) as VideoModel;
  const aspectRatio = String(input.aspectRatio || "16:9");
  const duration = Number(input.duration || 5);
  const modelConfig = getVideoModelConfig(model);
  const maxReferenceImages = modelConfig.maxReferenceImages ?? 1;
  const referenceImages = getBrandReferenceImages(ctx.brandContext, maxReferenceImages);

  try {
    const task = await submitGenerationTask({
      type: "video_generate",
      userId: ctx.userId,
      projectId: ctx.projectId,
      aiService: ctx.aiService,
      source: "agent",
      request: {
        projectId: ctx.projectId,
        prompt,
        aspectRatio: aspectRatio as "16:9",
        model,
        duration,
        referenceImages,
      },
    });

    // Emit pending status with taskId for frontend status card tracking
    await emitActionStatus(stream, "generate_video", "生成视频", "pending", {
      taskId: task.id,
    });

    // Emit generation_task_submitted event for frontend to create placeholder
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generation_task_submitted",
        taskId: task.id,
        projectId: ctx.projectId,
        mediaType: "video",
        prompt,
        aspectRatio,
      }),
    });

    ctx.extraMessageTexts.push(
      `[generate_video] taskId=${task.id} — Generation task submitted for video.`,
    );
  } catch (error) {
    const errorMessage =
      error instanceof GenerationTaskSubmissionError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Failed to submit video generation task";

    await emitActionStatus(stream, "generate_video", "视频生成失败", "error", {
      error: errorMessage,
    });
    ctx.extraMessageTexts.push(`[generate_video] Error: ${errorMessage}`);
  }
}

async function handleCreateCharacter(
  input: Record<string, unknown>,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<void> {
  const name = String(input.name || "");
  const imagePrompt = mergeBrandPromptPrefix(String(input.imagePrompt || ""), ctx.brandContext);
  const model = (ctx.generationOverrides?.imageModelId ?? DEFAULT_MODEL) as AIModel;
  const aspectRatio = String(input.aspectRatio || "3:4");
  const imageSize = "1K";
  const referenceImages = getBrandReferenceImages(ctx.brandContext, 14);

  try {
    const task = await submitGenerationTask({
      type: "image_generate",
      userId: ctx.userId,
      projectId: ctx.projectId,
      aiService: ctx.aiService,
      source: "agent",
      request: {
        projectId: ctx.projectId,
        prompt: imagePrompt,
        aspectRatio: aspectRatio as "1:1",
        imageSize: imageSize as "1K",
        model,
        numberOfImages: 1,
        referenceImages,
      },
    });

    // Emit pending status with taskId for frontend status card tracking
    await emitActionStatus(stream, "create_character", "创建角色", "pending", {
      taskId: task.id,
    });

    // Emit generation_task_submitted event with name for frontend to create character placeholder
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generation_task_submitted",
        taskId: task.id,
        projectId: ctx.projectId,
        mediaType: "image",
        prompt: imagePrompt,
        aspectRatio,
        name,
      }),
    });

    ctx.extraMessageTexts.push(
      `[create_character] taskId=${task.id} — Generation task submitted for character "${name}".`,
    );
  } catch (error) {
    const errorMessage =
      error instanceof GenerationTaskSubmissionError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Failed to submit character generation task";

    await emitActionStatus(stream, "create_character", "角色创建失败", "error", {
      error: errorMessage,
    });
    ctx.extraMessageTexts.push(`[create_character] Error: ${errorMessage}`);
  }
}

function mergeBrandPromptPrefix(prompt: string, brandContext?: BrandContext): string {
  const promptPrefix = stripEmbeddedImageData(brandContext?.agentSummary.promptPrefix.trim() ?? "");
  if (!promptPrefix || prompt.includes(promptPrefix)) return prompt;
  if (!prompt.trim()) return promptPrefix;
  return `${prompt}\n\n${promptPrefix}`;
}

function stripEmbeddedImageData(value: string) {
  return value.replace(/data:[^\s"'<>)]*;base64,[A-Za-z0-9+/=]+/gi, "[image reference]");
}

function getBrandReferenceImages(brandContext: BrandContext | undefined, limit: number): string[] {
  if (!brandContext) return [];
  return brandContext.references
    .filter((reference) => reference.useAsGenerationReference)
    .map((reference) => reference.url)
    .filter(Boolean)
    .slice(0, limit);
}
