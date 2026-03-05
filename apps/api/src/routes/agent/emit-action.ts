/**
 * Emit Action via SSE
 * Handles sending completed actions to the client, including server-side
 * image generation for generate_image and create_character_card_with_image actions.
 */

import type { AgentLLMAction } from "@repo/shared";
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
    const placeholderId = `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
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
    const placeholderId = `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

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
    const placeholderId = `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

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
