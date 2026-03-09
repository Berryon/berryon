/**
 * Agent Chat Route
 * POST / — SSE streaming endpoint for AI agent conversation
 * Uses XML tags for lightweight actions + Anthropic tool_use for heavy actions
 * Multi-turn loop: continues when <done value="false" /> or stop_reason="tool_use"
 */

import Anthropic from "@anthropic-ai/sdk";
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
import type { EmitActionContext } from "./emit-action";
import { emitToolAction, emitXMLAction } from "./emit-action";
import { buildTurnFeedback } from "./feedback";
import { buildDynamicSystemBlock, buildMessages, buildStaticSystemBlock } from "./prompt";
import { AGENT_TOOLS } from "./tools";
import type { ParsedXMLAction } from "./xml-parser";
import { parseXMLActions } from "./xml-parser";

const MAX_TURNS = 20;
const MAX_TOKENS = 8192;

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

type SSEStream = {
  writeSSE: (event: { event: string; data: string }) => Promise<void>;
};

interface ToolUseAction {
  toolUseId: string;
  name: string;
  input: Record<string, unknown>;
}

interface TurnResult {
  shouldContinue: boolean;
  messageTexts: string[];
  extraTexts: string[];
  /** Collected text from text blocks (contains XML) */
  rawText: string;
  /** Tool use blocks that need tool_result in next turn */
  toolUseBlocks: ToolUseAction[];
  /** All parsed actions (XML + tool_use) for feedback */
  allActions: ParsedXMLAction[];
}

/**
 * Execute a single LLM turn: stream response, parse XML + tool_use,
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
): Promise<TurnResult> {
  const extraMessageTexts: string[] = [];
  const turnCtx: EmitActionContext = { ...ctx, extraMessageTexts };

  // Collect text and tool_use blocks from the stream
  let fullText = "";
  const toolUseBlocks: ToolUseAction[] = [];
  let currentToolName = "";
  let currentToolId = "";
  let currentToolInput = "";
  let stopReason = "";

  // Streaming XML filter: only emit text inside <message> tags
  let insideMessage = false;
  let tagBuffer = "";

  const llmStart = performance.now();
  let llmFirstChunk: number | null = null;

  const messageStream = client.messages.stream({
    model: modelName,
    max_tokens: MAX_TOKENS,
    system: systemBlocks,
    messages: turnMessages as Anthropic.MessageParam[],
    tools: AGENT_TOOLS,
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
      }
    } else if (event.type === "content_block_delta") {
      if (event.delta.type === "text_delta") {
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
              } else if (tagBuffer === "</message>") {
                insideMessage = false;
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
      if (currentToolName && currentToolId) {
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
  console.log(
    `[Agent] LLM timing: total=${(llmEnd - llmStart).toFixed(0)}ms, TTFC=${llmFirstChunk ? (llmFirstChunk - llmStart).toFixed(0) : "N/A"}ms`,
  );
  console.log("[Agent] Raw text:", fullText.slice(0, 500));
  console.log(
    "[Agent] Tool use blocks:",
    toolUseBlocks.map((t) => t.name),
  );
  console.log("[Agent] Stop reason:", stopReason);

  // Parse XML actions from text
  const xmlActions = parseXMLActions(fullText);

  // Extract done value from XML
  const doneAction = xmlActions.find(
    (a): a is ParsedXMLAction & { _type: "done" } => a._type === "done",
  );
  const doneValue = doneAction?.value;

  // Emit XML actions (except message and done — message was already streamed)
  const messageTexts: string[] = [];
  for (const action of xmlActions) {
    if (action._type === "message") {
      messageTexts.push(action.text);
    } else if (action._type === "done") {
      // Skip — handled above
    } else {
      await emitXMLAction(action, stream, turnCtx);
    }
  }

  // Execute tool_use actions server-side
  for (const tool of toolUseBlocks) {
    await emitToolAction(tool, stream, turnCtx);
  }

  // Non-message, non-done XML actions for feedback
  const feedbackActions = xmlActions.filter((a) => a._type !== "message" && a._type !== "done");

  // Determine if we should continue
  // Continue if: done=false OR stop_reason=tool_use (tool needs result)
  const shouldContinue = doneValue === false || (stopReason === "tool_use" && doneValue !== true);

  console.log(
    "[Agent] Actions:",
    xmlActions.map((a) => a._type),
    "done:",
    doneValue,
    "shouldContinue:",
    shouldContinue,
  );

  return {
    shouldContinue,
    messageTexts,
    extraTexts: extraMessageTexts,
    rawText: fullText,
    toolUseBlocks,
    allActions: feedbackActions,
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
  if (!env.ANTHROPIC_API_KEY && !env.OPENROUTER_API_KEY) {
    return errors.serviceUnavailable(c, "AI agent is not configured (no LLM API key)");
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
    content: body.message,
  });

  const systemBlocks = [buildStaticSystemBlock(), buildDynamicSystemBlock(body.canvasContext)];
  const messages = buildMessages(chatHistory, body.message, body.canvasContext);

  const llm = createLLMProvider(env);
  const { client, model: modelName } = llm;

  return streamSSE(c, async (stream) => {
    try {
      const emitCtx: EmitActionContext = {
        aiService: c.var.aiService,
        r2Service: c.var.r2Service,
        userId: session.user.id,
        projectId: body.projectId,
        extraMessageTexts: [],
      };

      const allMessageTexts: string[] = [];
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
        );
        allMessageTexts.push(...turnResult.messageTexts, ...turnResult.extraTexts);

        console.log(
          `[Agent] === Turn ${turn + 1} end === shouldContinue:`,
          turnResult.shouldContinue,
        );

        if (!turnResult.shouldContinue) break;

        // Build next turn messages
        // Add assistant message (the raw XML text + tool_use blocks)
        const assistantContent: Anthropic.ContentBlockParam[] = [];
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
          // No tools, just feedback from XML actions
          const feedback = buildTurnFeedback(turnResult.allActions, turnResult.extraTexts);
          currentMessages.push({ role: "user" as const, content: feedback });
        }
      }

      const assistantText = allMessageTexts.join("\n");
      if (assistantText) {
        await db.insert(agentMessages).values({
          projectId: body.projectId,
          userId: session.user.id,
          role: "assistant",
          content: assistantText,
        });
      }

      await stream.writeSSE({ event: "done", data: JSON.stringify({}) });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("[Agent] Stream error:", message);
      await stream.writeSSE({ event: "error", data: JSON.stringify({ message }) });
    }
  });
});

/**
 * Build a tool_result content string for the next turn.
 */
function buildToolResult(tool: ToolUseAction, extraTexts: string[]): string {
  // Find matching extra text for this tool's result
  const relevantTexts = extraTexts.filter((t) => {
    if (tool.name === "generate_image") return t.includes("图片");
    if (tool.name === "generate_video") return t.includes("视频");
    if (tool.name === "parse_script") return t.includes("脚本");
    if (tool.name === "create_character_card_with_image") return t.includes("角色卡");
    return false;
  });

  if (relevantTexts.length > 0) {
    return relevantTexts.join("\n");
  }
  return `Tool ${tool.name} executed successfully.`;
}

export default chatRoute;
