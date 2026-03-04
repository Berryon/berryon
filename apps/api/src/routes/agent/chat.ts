/**
 * Agent Chat Route
 * POST / — SSE streaming endpoint for AI agent conversation
 * Streams structured actions via partialOutputStream
 * Persists user + assistant messages to DB automatically
 * Intercepts generate_image actions for server-side execution
 */

import { createAnthropic } from "@ai-sdk/anthropic";
import type { AgentLLMAction, AgentResponse } from "@repo/shared";
import { Output, streamText } from "ai";
import { asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { db } from "../../db";
import { agentMessages } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import { executeGenerateImage } from "./actions";
import { buildMessages, buildSystemPrompt } from "./prompt";
import { agentResponseSchema } from "./schema";

// Request body schema — chatHistory removed (read from DB)
const chatRequestSchema = z.object({
  projectId: z.string().min(1),
  message: z.string().min(1).max(10000),
  canvasContext: z.object({
    shapes: z.array(
      z.object({
        id: z.string(),
        type: z.string(),
        x: z.number(),
        y: z.number(),
        w: z.number(),
        h: z.number(),
        props: z.record(z.unknown()).optional(),
      }),
    ),
    selectedShapeIds: z.array(z.string()),
    viewportBounds: z.object({
      x: z.number(),
      y: z.number(),
      w: z.number(),
      h: z.number(),
    }),
    characterCards: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        description: z.string(),
        tags: z.array(z.string()),
        referenceImageUrls: z.array(z.string()),
      }),
    ),
  }),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

const chatRoute = new Hono();

chatRoute.post("/", async (c) => {
  // Auth check
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  // Parse and validate body
  let body: ChatRequest;
  try {
    const raw = await c.req.json();
    const result = chatRequestSchema.safeParse(raw);
    if (!result.success) {
      return errors.badRequest(c, "Invalid request body", result.error.issues);
    }
    body = result.data;
  } catch {
    return errors.badRequest(c, "Invalid JSON body");
  }

  // Project access check
  const { error } = await verifyProjectAccess(c, body.projectId, session.user.id);
  if (error) return error;

  // Check for Anthropic API key
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return errors.serviceUnavailable(c, "AI agent is not configured");
  }

  // Load chat history from DB
  const dbMessages = await db
    .select({ role: agentMessages.role, content: agentMessages.content })
    .from(agentMessages)
    .where(eq(agentMessages.projectId, body.projectId))
    .orderBy(asc(agentMessages.createdAt));

  const chatHistory = dbMessages.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));

  // Persist user message
  await db.insert(agentMessages).values({
    projectId: body.projectId,
    userId: session.user.id,
    role: "user",
    content: body.message,
  });

  // Build prompt
  const systemPrompt = buildSystemPrompt(body.canvasContext);
  const messages = buildMessages(chatHistory, body.message, body.canvasContext);

  // Create Anthropic provider with API key (and optional base URL for Poe etc.)
  const baseURL = process.env.ANTHROPIC_BASE_URL;
  const modelName = process.env.ANTHROPIC_MODEL || "claude-sonnet-4.6";
  const anthropic = createAnthropic({ apiKey, ...(baseURL && { baseURL }) });

  // Stream response via SSE
  return streamSSE(c, async (stream) => {
    try {
      const result = streamText({
        model: anthropic(modelName),
        system: systemPrompt,
        messages,
        output: Output.object({ schema: agentResponseSchema }),
      });

      // Track emitted actions to detect newly completed ones
      let emittedCount = 0;
      let lastMessageText = "";
      // Collects server-injected feedback texts for persistence (not from LLM output)
      const extraMessageTexts: string[] = [];

      const resolved = await result;
      type PartialResponse = {
        actions?: Array<Partial<AgentLLMAction> & { _type?: string; text?: string }>;
      };

      for await (const partial of resolved.partialOutputStream as AsyncIterable<PartialResponse>) {
        if (!partial?.actions) continue;
        const actions = partial.actions;

        // All actions before the last one are complete (LLM moved on to next)
        while (emittedCount < actions.length - 1) {
          const action = actions[emittedCount];
          if (!action?._type) {
            emittedCount++;
            continue;
          }
          await emitAction(action as AgentLLMAction, stream, lastMessageText, {
            aiService: c.var.aiService,
            r2Service: c.var.r2Service,
            userId: session.user.id,
            projectId: body.projectId,
            extraMessageTexts,
          });
          if (action._type === "message") {
            lastMessageText = "";
          }
          emittedCount++;
        }

        // The last action might still be in progress — stream message deltas
        const current = actions[actions.length - 1];
        if (current?._type === "message" && current.text) {
          const newText = current.text;
          if (newText.length > lastMessageText.length) {
            await stream.writeSSE({
              event: "message_delta",
              data: JSON.stringify({ text: newText.slice(lastMessageText.length) }),
            });
            lastMessageText = newText;
          }
        }
      }

      // Final complete output — emit the last action
      const final = (await resolved.output) as AgentResponse | undefined;
      if (final?.actions && final.actions.length > emittedCount) {
        for (let i = emittedCount; i < final.actions.length; i++) {
          const action = final.actions[i] as AgentLLMAction;
          await emitAction(action, stream, lastMessageText, {
            aiService: c.var.aiService,
            r2Service: c.var.r2Service,
            userId: session.user.id,
            projectId: body.projectId,
            extraMessageTexts,
          });
          if (action._type === "message") {
            lastMessageText = "";
          }
        }
      }

      // Persist assistant message — LLM message texts + server-injected feedback
      if (final?.actions) {
        const texts = final.actions
          .filter((a): a is AgentLLMAction & { _type: "message" } => a._type === "message")
          .map((a) => a.text);

        texts.push(...extraMessageTexts);

        const assistantText = texts.join("\n");
        if (assistantText) {
          await db.insert(agentMessages).values({
            projectId: body.projectId,
            userId: session.user.id,
            role: "assistant",
            content: assistantText,
          });
        }
      }

      // Signal completion
      await stream.writeSSE({
        event: "done",
        data: JSON.stringify({}),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("[Agent] Stream error:", message);
      await stream.writeSSE({
        event: "error",
        data: JSON.stringify({ message }),
      });
    }
  });
});

/**
 * Emit a single completed action via SSE.
 * For generate_image: executes server-side and sends start/result/error events.
 * For message: sends final delta. For others: sends action event.
 */
async function emitAction(
  action: AgentLLMAction,
  stream: { writeSSE: (event: { event: string; data: string }) => Promise<void> },
  lastMessageText: string,
  ctx: {
    aiService: import("../../services/types").IAIService;
    r2Service: import("../../services/types").IR2Service;
    userId: string;
    projectId: string;
    extraMessageTexts: string[];
  },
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

export default chatRoute;
