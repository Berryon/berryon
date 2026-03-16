/**
 * Emit Action via SSE
 * Routes all actions through tool_use. Emits canvas actions and action status updates.
 * Server-side execution for heavy actions (generate_image, generate_video, etc.)
 */

import Anthropic from "@anthropic-ai/sdk";
import { validateEnv } from "../../env";
import type { IAIService, IR2Service } from "../../services/types";
import { executeGenerateImage, executeGenerateVideo } from "./actions";
import { extractAllTags, getChildText, stripCodeBlock } from "./xml-response-parser";

export interface EmitActionContext {
  aiService: IAIService;
  r2Service: IR2Service;
  userId: string;
  projectId: string;
  extraMessageTexts: string[];
}

type SSEStream = {
  writeSSE: (event: { event: string; data: string }) => Promise<void>;
};

interface ToolUseAction {
  toolUseId: string;
  name: string;
  input: Record<string, unknown>;
}

function generatePlaceholderId(): string {
  return `placeholder-${crypto.randomUUID()}`;
}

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
  error?: string,
): Promise<void> {
  await stream.writeSSE({
    event: "action_status",
    data: JSON.stringify({ type, label, status, error }),
  });
}

/**
 * Emit a tool_use action via SSE.
 * Routes canvas actions to the frontend, heavy actions to server-side execution.
 */
export async function emitToolAction(
  tool: ToolUseAction,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<void> {
  switch (tool.name) {
    // --- Heavy server-side actions ---
    case "generate_image":
      await handleGenerateImage(tool.input, stream, ctx);
      break;
    case "generate_video":
      await handleGenerateVideo(tool.input, stream, ctx);
      break;
    case "create_character_card_with_image":
      await handleCreateCharacterCardWithImage(tool.input, stream, ctx);
      break;
    case "parse_script":
      await handleParseScript(tool.input, stream, ctx);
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

    case "create_character_card":
      await emitCanvasAction(stream, {
        _type: "create_character_card",
        name: String(tool.input.name || ""),
        description: String(tool.input.description || ""),
        tags: (tool.input.tags as string[]) || [],
        position: tool.input.position as { x: number; y: number } | undefined,
      });
      await emitActionStatus(
        stream,
        "create_character_card",
        `创建角色卡「${tool.input.name || "未命名"}」`,
        "success",
      );
      ctx.extraMessageTexts.push(`Created character card "${tool.input.name || "untitled"}"`);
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
  const placeholderId = generatePlaceholderId();
  const prompt = String(input.prompt || "");
  const aspectRatio = String(input.aspectRatio || "1:1");

  await emitActionStatus(stream, "generate_image", "生成图片", "pending");

  // Don't pass LLM's position — let frontend place it at viewport center
  await stream.writeSSE({
    event: "action",
    data: JSON.stringify({
      _type: "generate_image_start",
      placeholderId,
      prompt,
      aspectRatio,
    }),
  });

  const result = await executeGenerateImage(
    { _type: "generate_image", prompt, aspectRatio: aspectRatio as "1:1" },
    {
      aiService: ctx.aiService,
      r2Service: ctx.r2Service,
      userId: ctx.userId,
      projectId: ctx.projectId,
    },
  );

  if (result.success) {
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generate_image_result",
        placeholderId,
        imageUrl: result.imageUrl,
        imageId: result.imageId,
        width: result.width,
        height: result.height,
      }),
    });
    await emitActionStatus(stream, "generate_image", "图片已生成", "success");
    ctx.extraMessageTexts.push("图片已生成，已放置到画布上。");
  } else {
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generate_image_error",
        placeholderId,
        error: result.error,
      }),
    });
    await emitActionStatus(stream, "generate_image", "图片生成失败", "error", result.error);
    ctx.extraMessageTexts.push(`图片生成失败: ${result.error}`);
  }
}

async function handleGenerateVideo(
  input: Record<string, unknown>,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<void> {
  const placeholderId = generatePlaceholderId();
  const prompt = String(input.prompt || "");
  const aspectRatio = String(input.aspectRatio || "16:9");
  const duration = Number(input.duration || 8);

  await emitActionStatus(stream, "generate_video", "生成视频", "pending");

  // Don't pass LLM's position — let frontend place it at viewport center
  await stream.writeSSE({
    event: "action",
    data: JSON.stringify({
      _type: "generate_video_start",
      placeholderId,
      prompt,
      aspectRatio,
      duration,
    }),
  });

  const result = await executeGenerateVideo(
    { _type: "generate_video", prompt, aspectRatio: aspectRatio as "16:9", duration },
    {
      aiService: ctx.aiService,
      r2Service: ctx.r2Service,
      userId: ctx.userId,
      projectId: ctx.projectId,
    },
  );

  if (result.success) {
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generate_video_result",
        placeholderId,
        videoUrl: result.videoUrl,
        videoId: result.videoId,
        width: result.width,
        height: result.height,
      }),
    });
    await emitActionStatus(stream, "generate_video", "视频已生成", "success");
    ctx.extraMessageTexts.push("视频已生成，已放置到画布上。");
  } else {
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generate_video_error",
        placeholderId,
        error: result.error,
      }),
    });
    await emitActionStatus(stream, "generate_video", "视频生成失败", "error", result.error);
    ctx.extraMessageTexts.push(`视频生成失败: ${result.error}`);
  }
}

async function handleCreateCharacterCardWithImage(
  input: Record<string, unknown>,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<void> {
  const name = String(input.name || "");
  const description = String(input.description || "");
  const tags = (input.tags as string[]) || [];
  const imagePrompt = String(input.imagePrompt || "");
  const aspectRatio = String(input.aspectRatio || "3:4");
  const position = input.position as { x: number; y: number } | undefined;

  await emitActionStatus(stream, "create_character_card_with_image", "创建角色卡", "pending");

  // 1. Create character card on frontend
  await stream.writeSSE({
    event: "action",
    data: JSON.stringify({
      _type: "create_character_card",
      name,
      description,
      tags,
      position,
    }),
  });

  // 2. Generate reference image
  const placeholderId = generatePlaceholderId();
  await stream.writeSSE({
    event: "action",
    data: JSON.stringify({
      _type: "generate_image_start",
      placeholderId,
      prompt: imagePrompt,
      aspectRatio,
      characterCardName: name,
    }),
  });

  const result = await executeGenerateImage(
    { _type: "generate_image", prompt: imagePrompt, aspectRatio: aspectRatio as "1:1" },
    {
      aiService: ctx.aiService,
      r2Service: ctx.r2Service,
      userId: ctx.userId,
      projectId: ctx.projectId,
    },
  );

  if (result.success) {
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generate_image_result",
        placeholderId,
        imageUrl: result.imageUrl,
        imageId: result.imageId,
        width: result.width,
        height: result.height,
        characterCardName: name,
      }),
    });
    await emitActionStatus(stream, "create_character_card_with_image", "角色卡已创建", "success");
    ctx.extraMessageTexts.push("角色卡已创建，参考图片已生成。");
  } else {
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generate_image_error",
        placeholderId,
        error: result.error,
        characterCardName: name,
      }),
    });
    await emitActionStatus(
      stream,
      "create_character_card_with_image",
      "角色卡创建失败",
      "error",
      result.error,
    );
    ctx.extraMessageTexts.push(`角色卡已创建，但参考图片生成失败: ${result.error}`);
  }
}

async function handleParseScript(
  input: Record<string, unknown>,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<void> {
  const scriptShapeId = input.scriptShapeId ? String(input.scriptShapeId) : undefined;
  const scriptContent = String(input.scriptContent || "");
  const scriptTitle = String(input.scriptTitle || "未命名");
  const position = input.position as { x: number; y: number } | undefined;

  await emitActionStatus(stream, "parse_script", "解析分镜", "pending");

  await stream.writeSSE({
    event: "action",
    data: JSON.stringify({ _type: "parse_script_start", scriptShapeId }),
  });

  try {
    const env = validateEnv();
    const client = new Anthropic({
      apiKey: env.ANTHROPIC_API_KEY,
      baseURL: env.ANTHROPIC_BASE_URL || "https://api.anthropic.com/v1",
    });

    const prompt = `将以下脚本解析为分镜卡片序列。对每个场景或段落提取分镜信息。

## 返回 XML 格式
<cards>
  <card order="0" title="场景名" shotType="medium">
    <description>Visual description in English for AI image generation</description>
    <dialogue>台词或旁白（中文原文）</dialogue>
  </card>
</cards>

## 字段说明
- order（属性）：序号，从 0 开始
- title（属性）：简短的场景名称（中文）
- shotType（属性）：镜头类型 close-up / medium / wide / aerial / pov / over-shoulder
- description：用于 AI 图片生成的视觉描述（英文效果更好）
- dialogue：台词或旁白（中文原文，无则留空）

脚本标题：${scriptTitle}
脚本内容：
${scriptContent}`;

    const message = await client.messages.create({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6",
      max_tokens: 4096,
      messages: [{ role: "user", content: prompt }],
    });

    const rawText = message.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");

    const xml = stripCodeBlock(rawText);
    const cardTags = extractAllTags(xml, "card");
    const cards = cardTags.map((tag) => ({
      order: Number(tag.attrs.order ?? 0),
      title: tag.attrs.title || "",
      description: getChildText(tag.content, "description"),
      dialogue: getChildText(tag.content, "dialogue"),
      shotType: tag.attrs.shotType || "medium",
    }));

    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "parse_script_result",
        scriptShapeId,
        scriptTitle,
        cards,
        position,
      }),
    });

    await emitActionStatus(stream, "parse_script", "分镜已解析", "success");
    ctx.extraMessageTexts.push(`脚本已解析为 ${cards.length} 个分镜卡片。`);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Script parsing failed";

    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "parse_script_error",
        scriptShapeId,
        error: errorMessage,
      }),
    });

    await emitActionStatus(stream, "parse_script", "分镜解析失败", "error", errorMessage);
    ctx.extraMessageTexts.push(`脚本解析失败: ${errorMessage}`);
  }
}
