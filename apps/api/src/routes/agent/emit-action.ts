/**
 * Emit Action via SSE
 * Handles emitting XML-parsed actions and tool_use actions to the client.
 * Server-side execution for tool_use actions (generate_image, generate_video, etc.)
 */

import Anthropic from "@anthropic-ai/sdk";
import { validateEnv } from "../../env";
import type { IAIService, IR2Service } from "../../services/types";
import { executeGenerateImage, executeGenerateVideo } from "./actions";
import type { ParsedXMLAction } from "./xml-parser";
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

/**
 * Emit an XML-parsed action via SSE.
 * These are lightweight frontend-executed actions.
 */
export async function emitXMLAction(
  action: ParsedXMLAction,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<void> {
  switch (action._type) {
    case "create_script": {
      await stream.writeSSE({
        event: "action",
        data: JSON.stringify(action),
      });
      const msg = "\n\n✅ 脚本已创建到画布上。";
      await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: msg }) });
      ctx.extraMessageTexts.push(msg.trim());
      break;
    }
    case "update_script": {
      await stream.writeSSE({
        event: "action",
        data: JSON.stringify(action),
      });
      const msg = "\n\n✅ 脚本已更新。";
      await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: msg }) });
      ctx.extraMessageTexts.push(msg.trim());
      break;
    }
    case "create_character_card":
    case "update_character_card":
    case "move_shape":
    case "delete_shape":
    case "select_shape":
    case "arrange_shapes": {
      await stream.writeSSE({
        event: "action",
        data: JSON.stringify(action),
      });
      break;
    }
    // message and done are handled in chat.ts, not here
  }
}

/**
 * Emit a tool_use action via SSE.
 * These are server-executed heavy actions (image/video gen, script parsing).
 */
export async function emitToolAction(
  tool: ToolUseAction,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<void> {
  switch (tool.name) {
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

  // Emit immediate feedback so the user doesn't stare at an empty bubble
  const pendingMsg = "\n\n⏳ 正在生成图片，请稍候...";
  await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: pendingMsg }) });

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
    const successMsg = "\n\n✅ 图片已生成，已放置到画布上。";
    await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: successMsg }) });
    ctx.extraMessageTexts.push(successMsg.trim());
  } else {
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generate_image_error",
        placeholderId,
        error: result.error,
      }),
    });
    const errorMsg = `\n\n⚠️ 图片生成失败: ${result.error}`;
    await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: errorMsg }) });
    ctx.extraMessageTexts.push(errorMsg.trim());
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

  // Emit immediate feedback
  const pendingMsg = "\n\n⏳ 正在生成视频，请稍候...";
  await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: pendingMsg }) });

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
    const successMsg = "\n\n✅ 视频已生成，已放置到画布上。";
    await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: successMsg }) });
    ctx.extraMessageTexts.push(successMsg.trim());
  } else {
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generate_video_error",
        placeholderId,
        error: result.error,
      }),
    });
    const errorMsg = `\n\n⚠️ 视频生成失败: ${result.error}`;
    await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: errorMsg }) });
    ctx.extraMessageTexts.push(errorMsg.trim());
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
    const successMsg = "\n\n✅ 角色卡已创建，参考图片已生成。";
    await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: successMsg }) });
    ctx.extraMessageTexts.push(successMsg.trim());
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
    const errorMsg = `\n\n⚠️ 角色卡已创建，但参考图片生成失败: ${result.error}`;
    await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: errorMsg }) });
    ctx.extraMessageTexts.push(errorMsg.trim());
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

    const successMsg = `\n\n✅ 脚本已解析为 ${cards.length} 个分镜卡片。`;
    await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: successMsg }) });
    ctx.extraMessageTexts.push(successMsg.trim());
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

    const errorMsg = `\n\n⚠️ 脚本解析失败: ${errorMessage}`;
    await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: errorMsg }) });
    ctx.extraMessageTexts.push(errorMsg.trim());
  }
}
