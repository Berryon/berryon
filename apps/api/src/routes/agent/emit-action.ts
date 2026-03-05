/**
 * Emit Action via SSE
 * Handles sending completed actions to the client, including server-side
 * image generation for generate_image and create_character_card_with_image actions.
 */

import Anthropic from "@anthropic-ai/sdk";
import type { AgentLLMAction } from "@repo/shared";
import { jsonrepair } from "jsonrepair";
import { validateEnv } from "../../env";
import type { IAIService, IR2Service } from "../../services/types";
import { executeGenerateImage, executeGenerateVideo } from "./actions";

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

function generatePlaceholderId(): string {
  return `placeholder-${crypto.randomUUID()}`;
}

/**
 * Emit a single completed action via SSE.
 * For generate_image: executes server-side and sends start/result/error events.
 * For message: sends final delta. For others: sends action event.
 */
export async function emitAction(
  action: AgentLLMAction,
  stream: SSEStream,
  lastMessageText: string,
  ctx: EmitActionContext,
): Promise<void> {
  if (action._type === "create_character_card_with_image") {
    // 1. Send create_character_card SSE → frontend creates character card
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "create_character_card",
        name: action.name,
        description: action.description,
        tags: action.tags,
        position: action.position,
      }),
    });

    // 2. Send generate_image_start SSE → frontend creates placeholder
    const placeholderId = generatePlaceholderId();
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generate_image_start",
        placeholderId,
        prompt: action.imagePrompt,
        aspectRatio: action.aspectRatio,
        characterCardName: action.name,
      }),
    });

    // 3. Execute image generation (reuse executeGenerateImage)
    const result = await executeGenerateImage(
      { _type: "generate_image", prompt: action.imagePrompt, aspectRatio: action.aspectRatio },
      {
        aiService: ctx.aiService,
        r2Service: ctx.r2Service,
        userId: ctx.userId,
        projectId: ctx.projectId,
      },
    );

    // 4. Send result SSE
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
          characterCardName: action.name,
        }),
      });
      const successMsg = "\n\n✅ 角色卡已创建，参考图片已生成。";
      await stream.writeSSE({
        event: "message_delta",
        data: JSON.stringify({ text: successMsg }),
      });
      ctx.extraMessageTexts.push(successMsg.trim());
    } else {
      await stream.writeSSE({
        event: "action",
        data: JSON.stringify({
          _type: "generate_image_error",
          placeholderId,
          error: result.error,
          characterCardName: action.name,
        }),
      });
      const errorMsg = `\n\n⚠️ 角色卡已创建，但参考图片生成失败: ${result.error}`;
      await stream.writeSSE({
        event: "message_delta",
        data: JSON.stringify({ text: errorMsg }),
      });
      ctx.extraMessageTexts.push(errorMsg.trim());
    }
  } else if (action._type === "generate_image") {
    const placeholderId = generatePlaceholderId();

    // Notify frontend to create placeholder
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generate_image_start",
        placeholderId,
        prompt: action.prompt,
        aspectRatio: action.aspectRatio,
        position: action.position,
      }),
    });

    // Execute image generation
    const result = await executeGenerateImage(action, {
      aiService: ctx.aiService,
      r2Service: ctx.r2Service,
      userId: ctx.userId,
      projectId: ctx.projectId,
    });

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
      // Send completion feedback as message_delta so it shows in chat
      const successMsg = "\n\n✅ 图片已生成，已放置到画布上。";
      await stream.writeSSE({
        event: "message_delta",
        data: JSON.stringify({ text: successMsg }),
      });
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
      // Send error feedback as message_delta so it shows in chat
      const errorMsg = `\n\n⚠️ 图片生成失败: ${result.error}`;
      await stream.writeSSE({
        event: "message_delta",
        data: JSON.stringify({ text: errorMsg }),
      });
      ctx.extraMessageTexts.push(errorMsg.trim());
    }
  } else if (action._type === "generate_video") {
    const placeholderId = generatePlaceholderId();

    // Notify frontend to create video placeholder
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "generate_video_start",
        placeholderId,
        prompt: action.prompt,
        aspectRatio: action.aspectRatio,
        duration: action.duration,
        position: action.position,
      }),
    });

    // Execute video generation (may take several minutes)
    const result = await executeGenerateVideo(action, {
      aiService: ctx.aiService,
      r2Service: ctx.r2Service,
      userId: ctx.userId,
      projectId: ctx.projectId,
    });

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
      await stream.writeSSE({
        event: "message_delta",
        data: JSON.stringify({ text: successMsg }),
      });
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
      await stream.writeSSE({
        event: "message_delta",
        data: JSON.stringify({ text: errorMsg }),
      });
      ctx.extraMessageTexts.push(errorMsg.trim());
    }
  } else if (action._type === "create_script") {
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify(action),
    });
    const msg = `\n\n✅ 脚本已创建到画布上。`;
    await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: msg }) });
    ctx.extraMessageTexts.push(msg.trim());
  } else if (action._type === "update_script") {
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify(action),
    });
    const msg = "\n\n✅ 脚本已更新。";
    await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: msg }) });
    ctx.extraMessageTexts.push(msg.trim());
  } else if (action._type === "parse_script") {
    // 1. Send parse_script_start SSE
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify({
        _type: "parse_script_start",
        scriptShapeId: action.scriptShapeId, // may be undefined
      }),
    });

    try {
      const env = validateEnv();
      const client = new Anthropic({
        apiKey: env.ANTHROPIC_API_KEY,
        baseURL: env.ANTHROPIC_BASE_URL || "https://api.anthropic.com/v1",
      });

      const prompt = `将以下脚本解析为分镜帧序列。对每个场景提取：
- description：用于 AI 图片生成的视觉描述（英文效果更好）
- dialogue：台词或旁白
- shotType：镜头类型，从以下选择：close-up / medium / wide / aerial / pov / over-shoulder

返回 JSON 格式：{"frames":[{"order":0,"description":"...","dialogue":"...","shotType":"medium"},...]}

脚本标题：${action.scriptTitle || "未命名"}
脚本内容：
${action.scriptContent}`;

      const message = await client.messages.create({
        model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6",
        max_tokens: 4096,
        messages: [{ role: "user", content: prompt }],
      });

      const rawText = message.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");

      // Extract JSON from markdown code blocks if present
      const codeBlockMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)```/);
      const textToParse = codeBlockMatch ? codeBlockMatch[1] : rawText;

      const repaired = jsonrepair(textToParse);
      const parsed = JSON.parse(repaired);
      const frames: Array<{
        order: number;
        description: string;
        dialogue: string;
        shotType: string;
      }> = Array.isArray(parsed.frames) ? parsed.frames : parsed;

      // 2. Send parse_script_result SSE
      await stream.writeSSE({
        event: "action",
        data: JSON.stringify({
          _type: "parse_script_result",
          scriptShapeId: action.scriptShapeId, // may be undefined
          frames,
          position: action.position,
        }),
      });

      const successMsg = `\n\n✅ 脚本已解析为 ${frames.length} 个分镜帧。`;
      await stream.writeSSE({
        event: "message_delta",
        data: JSON.stringify({ text: successMsg }),
      });
      ctx.extraMessageTexts.push(successMsg.trim());
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Script parsing failed";

      // 3. Send parse_script_error SSE
      await stream.writeSSE({
        event: "action",
        data: JSON.stringify({
          _type: "parse_script_error",
          scriptShapeId: action.scriptShapeId, // may be undefined
          error: errorMessage,
        }),
      });

      const errorMsg = `\n\n⚠️ 脚本解析失败: ${errorMessage}`;
      await stream.writeSSE({
        event: "message_delta",
        data: JSON.stringify({ text: errorMsg }),
      });
      ctx.extraMessageTexts.push(errorMsg.trim());
    }
  } else if (action._type === "message") {
    // Send final delta for this message action
    const text = action.text || "";
    if (text.length > lastMessageText.length) {
      await stream.writeSSE({
        event: "message_delta",
        data: JSON.stringify({ text: text.slice(lastMessageText.length) }),
      });
    }
  } else {
    await stream.writeSSE({
      event: "action",
      data: JSON.stringify(action),
    });
  }
}
