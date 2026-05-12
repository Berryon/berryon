/**
 * Agent Chat Route
 * POST / — SSE streaming endpoint for AI agent conversation
 * Uses <message> XML for chat text + Anthropic tool_use for all actions
 * Multi-turn loop: continues when stop_reason="tool_use" and tools are present
 */

import type Anthropic from "@anthropic-ai/sdk";
import { asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { db } from "../../db";
import { agentMessages } from "../../db/schema";
import { env } from "../../env";
import { createLLMProvider } from "../../lib/llm-provider";
import { getSessionOrMock } from "../../lib/mock-session";
import { AGENT_CHAT_LIMIT, checkRateLimit, getAgentChatRateLimitKey } from "../../lib/rate-limit";
import { errors } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import { type TurnLog, createTurnLog, writeSessionLog } from "./agent-logger";
import type { EmitActionContext } from "./emit-action";
import { buildDynamicSystemBlock, buildMessages, buildStaticSystemBlock } from "./prompt";
import { streamAndEmitTurn } from "./stream-turn";
import { buildToolResult } from "./tool-result";
import { buildAgentTools } from "./tools";

const MAX_TURNS = 20;

const generationOverridesSchema = z
  .object({
    imageModelId: z.string().optional(),
    videoModelId: z.string().optional(),
  })
  .optional();

const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

const brandColorSchema = z.object({
  name: z.string().optional(),
  hex: hexColorSchema,
  usage: z.string().optional(),
});

const brandReferenceSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["logo", "product", "mood", "layout", "other"]),
  url: z.string().min(1),
  note: z.string().optional(),
  useAsGenerationReference: z.boolean(),
});

const brandContextSchema = z.object({
  brandName: z.string(),
  positioning: z.string(),
  audience: z.string().optional(),
  keywords: z.array(z.string()),
  styleSummary: z.string(),
  colors: z.array(brandColorSchema),
  typography: z.object({
    fontFamilies: z.array(z.string()).optional(),
    personality: z.string(),
    hierarchyNotes: z.string().optional(),
  }),
  references: z.array(brandReferenceSchema),
  mustUse: z.array(z.string()),
  avoid: z.array(z.string()),
  agentSummary: z.object({
    promptPrefix: z.string(),
    referenceStrategy: z.string(),
    updatedAt: z.string().datetime(),
  }),
});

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
  }),
  generationOverrides: generationOverridesSchema,
  brandContext: brandContextSchema.optional(),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

const chatRoute = new Hono();

chatRoute.post("/", async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);

  // Each turn can trigger tool_use that burns credits + AI spend,
  // so cap per-user chat throughput before any DB/LLM work.
  const limit = checkRateLimit(getAgentChatRateLimitKey(session.user.id), AGENT_CHAT_LIMIT);
  if (limit.limited) {
    c.header("Retry-After", Math.ceil(limit.resetMs / 1000).toString());
    return errors.tooManyRequests(c);
  }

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

  const { error } = await verifyProjectAccess(c, body.projectId, session.user.id);
  if (error) return error;

  const anthropicApiKey = process.env.ANTHROPIC_API_KEY ?? env.ANTHROPIC_API_KEY;
  if (!anthropicApiKey) {
    return errors.serviceUnavailable(c, "AI agent is not configured (no ANTHROPIC_API_KEY)");
  }

  const dbMessages = await db
    .select({ role: agentMessages.role, content: agentMessages.content })
    .from(agentMessages)
    .where(eq(agentMessages.projectId, body.projectId))
    .orderBy(asc(agentMessages.createdAt));

  const chatHistory = dbMessages.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));

  await db.insert(agentMessages).values({
    projectId: body.projectId,
    userId: session.user.id,
    role: "user",
    content: [{ type: "text", content: body.message }],
  });

  const systemBlocks = [
    buildStaticSystemBlock(),
    buildDynamicSystemBlock(body.canvasContext, body.brandContext),
  ];
  const messages = buildMessages(chatHistory, body.message, body.canvasContext);

  const llm = createLLMProvider(env);
  const { client, model: modelName } = llm;

  const agentTools = buildAgentTools({
    imageModelPreference: body.generationOverrides?.imageModelId,
    videoModelPreference: body.generationOverrides?.videoModelId,
  });

  const sessionId = crypto.randomUUID();
  const sessionStart = performance.now();

  return streamSSE(c, async (stream) => {
    const turnLogs: TurnLog[] = [];
    const allMessageTexts: string[] = [];
    let sessionError: string | undefined;

    // Create abort controller to propagate client disconnect to LLM streams
    const clientAbort = new AbortController();
    stream.onAbort(() => {
      console.log("[Agent] SSE stream aborted by client");
      clientAbort.abort();
    });

    try {
      const emitCtx: EmitActionContext = {
        aiService: c.var.aiService,
        userId: session.user.id,
        projectId: body.projectId,
        extraMessageTexts: [],
        generationOverrides: body.generationOverrides,
        brandContext: body.brandContext,
      };

      let currentMessages: Array<{
        role: "user" | "assistant";
        content: string | Anthropic.ContentBlockParam[];
      }> = messages.map((m) => ({ ...m }));

      for (let turn = 0; turn < MAX_TURNS; turn++) {
        // Check if client disconnected before starting turn
        if (clientAbort.signal.aborted) {
          console.log("[Agent] Client disconnected, stopping multi-turn loop");
          break;
        }

        console.log(`[Agent] === Turn ${turn + 1}/${MAX_TURNS} start ===`);
        const turnResult = await streamAndEmitTurn(
          client,
          modelName,
          systemBlocks,
          currentMessages,
          stream,
          emitCtx,
          agentTools,
          clientAbort.signal,
        );
        allMessageTexts.push(...turnResult.messageTexts);
        turnLogs.push(createTurnLog(sessionId, turn, turnResult.turnLogData));

        // Guard: if LLM returned completely empty response (no text, no tools),
        // emit a fallback message so the user doesn't see a silent void.
        const isEmpty =
          turnResult.messageTexts.length === 0 &&
          turnResult.toolUseBlocks.length === 0 &&
          !turnResult.rawText.trim();
        if (isEmpty) {
          console.warn(`[Agent] Turn ${turn + 1} returned empty response, emitting fallback`);
          const fallback = "Sorry, I didn't generate a response. Please try again.";
          await stream.writeSSE({ event: "text_segment_start", data: JSON.stringify({}) });
          await stream.writeSSE({
            event: "message_delta",
            data: JSON.stringify({ text: fallback }),
          });
          await stream.writeSSE({ event: "text_segment_end", data: JSON.stringify({}) });
          allMessageTexts.push(fallback);
          break;
        }

        console.log(
          `[Agent] === Turn ${turn + 1} end === shouldContinue:`,
          turnResult.shouldContinue,
        );

        if (!turnResult.shouldContinue) break;

        // Build next turn messages
        // Add assistant message with ALL content blocks (thinking + text + tool_use).
        // Providers like MiniMax require complete round-trip of assistant content.
        const assistantContent: Anthropic.ContentBlockParam[] = [];
        for (const thinking of turnResult.thinkingBlocks) {
          assistantContent.push({ type: "thinking", thinking } as Anthropic.ContentBlockParam);
        }
        if (turnResult.rawText) {
          assistantContent.push({ type: "text", text: turnResult.rawText });
        }
        for (const tool of turnResult.toolUseBlocks) {
          assistantContent.push({
            type: "tool_use",
            id: tool.toolUseId,
            name: tool.name,
            input: tool.input,
          });
        }

        currentMessages = [
          ...currentMessages,
          { role: "assistant" as const, content: assistantContent },
        ];

        // Add tool results if there were tool_use blocks
        if (turnResult.toolUseBlocks.length > 0) {
          const toolResults: Anthropic.ToolResultBlockParam[] = turnResult.toolUseBlocks.map(
            (tool) => ({
              type: "tool_result" as const,
              tool_use_id: tool.toolUseId,
              content: buildToolResult(tool, turnResult.extraTexts),
            }),
          );
          currentMessages.push({
            role: "user" as const,
            content: toolResults as unknown as Anthropic.ContentBlockParam[],
          });
        } else {
          currentMessages.push({
            role: "user" as const,
            content: "[System: Actions executed successfully.]",
          });
        }
      }

      const assistantSegments = allMessageTexts.map((text) => ({
        type: "text" as const,
        content: text,
      }));
      if (assistantSegments.length > 0) {
        await db.insert(agentMessages).values({
          projectId: body.projectId,
          userId: session.user.id,
          role: "assistant",
          content: assistantSegments,
        });
      }

      await stream.writeSSE({ event: "done", data: JSON.stringify({}) });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      sessionError = message;
      console.error("[Agent] Stream error:", message);
      await stream.writeSSE({ event: "error", data: JSON.stringify({ message }) });
    } finally {
      // Write JSONL log (fire-and-forget, never block the response)
      try {
        writeSessionLog({
          sessionId,
          projectId: body.projectId,
          userId: session.user.id,
          timestamp: new Date().toISOString(),
          userMessage: body.message,
          model: modelName,
          totalTurns: turnLogs.length,
          totalDurationMs: performance.now() - sessionStart,
          finalMessageTexts: allMessageTexts,
          turns: turnLogs,
          error: sessionError,
        });
      } catch {
        // Logging must never crash the request
      }
    }
  });
});

export default chatRoute;
