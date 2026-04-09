/**
 * Agent Chat Route
 * POST / — SSE streaming endpoint for AI agent conversation
 * Uses <message> XML for chat text + Anthropic tool_use for all actions
 * Multi-turn loop: continues when stop_reason="tool_use" and tools are present
 */

import type Anthropic from "@anthropic-ai/sdk";
import type { TextBlockParam } from "@anthropic-ai/sdk/resources/messages/messages";
import { asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { db } from "../../db";
import { agentMessages } from "../../db/schema";
import { validateEnv } from "../../env";
import { createLLMProvider } from "../../lib/llm-provider";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import { type TurnLog, createTurnLog, writeSessionLog } from "./agent-logger";
import type { EmitActionContext } from "./emit-action";
import { emitToolAction } from "./emit-action";
import { buildDynamicSystemBlock, buildMessages, buildStaticSystemBlock } from "./prompt";
import { type ToolUseAction, buildToolResult } from "./tool-result";
import { buildAgentTools } from "./tools";
import { extractMessagePayload, parseMessages } from "./xml-parser";

const MAX_TURNS = 20;
const MAX_TOKENS = 8192;

const generationOverridesSchema = z
  .object({
    imageModelId: z.string().optional(),
    videoModelId: z.string().optional(),
  })
  .optional();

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
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

type SSEStream = {
  writeSSE: (event: { event: string; data: string }) => Promise<void>;
};

interface TurnResult {
  shouldContinue: boolean;
  messageTexts: string[];
  extraTexts: string[];
  /** Collected text from text blocks (contains XML) */
  rawText: string;
  /** Tool use blocks that need tool_result in next turn */
  toolUseBlocks: ToolUseAction[];
  /** Thinking blocks to round-trip in assistant messages (required by some providers) */
  thinkingBlocks: string[];
  /** Logging data for this turn */
  turnLogData: Omit<TurnLog, "sessionId" | "turnIndex" | "timestamp" | "anomalies">;
}

/**
 * Execute a single LLM turn: stream response, parse messages + tool_use,
 * emit SSE events, execute server-side tool actions.
 */
async function streamAndEmitTurn(
  client: Anthropic,
  modelName: string,
  systemBlocks: TextBlockParam[],
  turnMessages: Array<{
    role: "user" | "assistant";
    content: string | Anthropic.ContentBlockParam[];
  }>,
  stream: SSEStream,
  ctx: EmitActionContext,
  tools: Anthropic.Tool[],
): Promise<TurnResult> {
  const extraMessageTexts: string[] = [];
  const turnCtx: EmitActionContext = { ...ctx, extraMessageTexts };

  // Collect text, tool_use, and thinking blocks from the stream
  let fullText = "";
  const toolUseBlocks: ToolUseAction[] = [];
  let currentToolName = "";
  let currentToolId = "";
  let currentToolInput = "";
  let stopReason = "";

  // Track thinking blocks for providers that require full content round-trip (e.g. MiniMax)
  let currentThinkingText = "";
  let insideThinking = false;
  const thinkingBlocks: string[] = [];

  // Streaming XML filter: only emit text inside <message> tags
  let insideMessage = false;
  let everEnteredMessage = false;
  let tagBuffer = "";

  const llmStart = performance.now();
  let llmFirstChunk: number | null = null;

  const messageStream = client.messages.stream({
    model: modelName,
    max_tokens: MAX_TOKENS,
    system: systemBlocks,
    messages: turnMessages as Anthropic.MessageParam[],
    tools,
    tool_choice: { type: "auto" },
  });

  for await (const event of messageStream) {
    if (!llmFirstChunk) {
      llmFirstChunk = performance.now();
      console.log(`[Agent] LLM first chunk: ${(llmFirstChunk - llmStart).toFixed(0)}ms`);
    }
    if (event.type === "content_block_start") {
      if (event.content_block.type === "tool_use") {
        currentToolName = event.content_block.name;
        currentToolId = event.content_block.id;
        currentToolInput = "";
      } else if (event.content_block.type === "thinking") {
        insideThinking = true;
        currentThinkingText = "";
      }
    } else if (event.type === "content_block_delta") {
      if (event.delta.type === "thinking_delta") {
        currentThinkingText += (event.delta as { thinking: string }).thinking;
      } else if (event.delta.type === "text_delta") {
        const chunk = event.delta.text;
        fullText += chunk;

        // Stream only content inside <message>...</message> to the client.
        // Process char-by-char to handle tags split across chunks, batch output.
        let pendingText = "";
        for (const ch of chunk) {
          if (ch === "<") {
            // Flush pending text before entering a tag
            if (pendingText && insideMessage) {
              await stream.writeSSE({
                event: "message_delta",
                data: JSON.stringify({ text: pendingText }),
              });
              pendingText = "";
            }
            tagBuffer = "<";
          } else if (tagBuffer) {
            tagBuffer += ch;
            if (ch === ">") {
              if (tagBuffer === "<message>") {
                insideMessage = true;
                everEnteredMessage = true;
                await stream.writeSSE({ event: "text_segment_start", data: JSON.stringify({}) });
              } else if (tagBuffer === "</message>") {
                insideMessage = false;
                await stream.writeSSE({ event: "text_segment_end", data: JSON.stringify({}) });
              }
              tagBuffer = "";
            }
          } else if (insideMessage) {
            pendingText += ch;
          }
        }
        // Flush remaining text from this chunk
        if (pendingText) {
          await stream.writeSSE({
            event: "message_delta",
            data: JSON.stringify({ text: pendingText }),
          });
        }
      } else if (event.delta.type === "input_json_delta") {
        currentToolInput += event.delta.partial_json;
      }
    } else if (event.type === "content_block_stop") {
      if (insideThinking) {
        if (currentThinkingText) {
          thinkingBlocks.push(currentThinkingText);
        }
        insideThinking = false;
        currentThinkingText = "";
      } else if (currentToolName && currentToolId) {
        try {
          const input = currentToolInput ? JSON.parse(currentToolInput) : {};
          toolUseBlocks.push({
            toolUseId: currentToolId,
            name: currentToolName,
            input,
          });
        } catch {
          console.warn("[Agent] Failed to parse tool input:", currentToolInput.slice(0, 200));
        }
        currentToolName = "";
        currentToolId = "";
        currentToolInput = "";
      }
    } else if (event.type === "message_delta") {
      stopReason = (event as { delta: { stop_reason?: string } }).delta.stop_reason || "";
    }
  }

  const llmEnd = performance.now();

  // Parse messages from text (only <message> tags)
  const messages = parseMessages(fullText);
  const messageTexts = messages.map((m) => m.text);
  const outsideMessageText = extractMessagePayload(fullText).outsideText;

  // Fallback: if LLM didn't use <message> tags, emit raw text as message
  // Strip any residual XML-like tags to avoid leaking markup
  if (!everEnteredMessage && fullText.trim()) {
    const cleanText = fullText.replace(/<\/?[a-z_]+[^>]*>/gi, "").trim();
    if (cleanText) {
      await stream.writeSSE({ event: "text_segment_start", data: JSON.stringify({}) });
      await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: cleanText }) });
      await stream.writeSSE({ event: "text_segment_end", data: JSON.stringify({}) });
      messageTexts.push(cleanText);
    }
  }

  // Provider responses are not always well-formed: some models put only the first sentence
  // inside <message> and continue the actual answer outside the tag. Do not silently drop it.
  if (everEnteredMessage && outsideMessageText) {
    await stream.writeSSE({
      event: "message_delta",
      data: JSON.stringify({ text: outsideMessageText }),
    });
    messageTexts.push(outsideMessageText);
  }

  // All tool_use blocks are real actions — emit each one
  for (const tool of toolUseBlocks) {
    await emitToolAction(tool, stream, turnCtx);
  }

  // Flow control: continue only if LLM requested tool_use and there are tools to process
  const shouldContinue = stopReason === "tool_use" && toolUseBlocks.length > 0;

  console.log(
    `[Agent] LLM timing: total=${(llmEnd - llmStart).toFixed(0)}ms, TTFC=${llmFirstChunk ? (llmFirstChunk - llmStart).toFixed(0) : "N/A"}ms`,
  );
  console.log("[Agent] Raw text:", fullText.slice(0, 500));
  console.log(
    "[Agent] Tool use blocks:",
    toolUseBlocks.map((t) => t.name),
  );
  console.log("[Agent] Stop reason:", stopReason, "shouldContinue:", shouldContinue);

  const turnLogData: TurnResult["turnLogData"] = {
    model: modelName,
    systemPromptChars: systemBlocks.reduce((n, b) => n + b.text.length, 0),
    messageCount: turnMessages.length,
    toolCount: tools.length,
    rawText: fullText,
    stopReason,
    ttfcMs: llmFirstChunk ? llmFirstChunk - llmStart : null,
    totalMs: llmEnd - llmStart,
    hasMessageTag: everEnteredMessage,
    toolUseBlocks: toolUseBlocks.map((t) => ({ name: t.name, inputKeys: Object.keys(t.input) })),
    shouldContinue,
  };

  return {
    shouldContinue,
    messageTexts,
    extraTexts: extraMessageTexts,
    rawText: fullText,
    toolUseBlocks,
    thinkingBlocks,
    turnLogData,
  };
}

const chatRoute = new Hono();

chatRoute.post("/", async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);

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

  const env = validateEnv();
  if (!env.ANTHROPIC_API_KEY) {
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

  const systemBlocks = [buildStaticSystemBlock(), buildDynamicSystemBlock(body.canvasContext)];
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

    try {
      const emitCtx: EmitActionContext = {
        aiService: c.var.aiService,
        userId: session.user.id,
        projectId: body.projectId,
        extraMessageTexts: [],
        generationOverrides: body.generationOverrides,
      };

      let currentMessages: Array<{
        role: "user" | "assistant";
        content: string | Anthropic.ContentBlockParam[];
      }> = messages.map((m) => ({ ...m }));

      for (let turn = 0; turn < MAX_TURNS; turn++) {
        console.log(`[Agent] === Turn ${turn + 1}/${MAX_TURNS} start ===`);
        const turnResult = await streamAndEmitTurn(
          client,
          modelName,
          systemBlocks,
          currentMessages,
          stream,
          emitCtx,
          agentTools,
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
