/**
 * Agent Chat Route
 * POST / — SSE streaming endpoint for AI agent conversation
 * Supports multi-turn agent loop: LLM sets done=false to continue
 * Uses @anthropic-ai/sdk for direct Claude API access
 * Persists user + assistant messages to DB automatically
 * Intercepts generate_image actions for server-side execution
 */

import Anthropic from "@anthropic-ai/sdk";
import type { TextBlockParam } from "@anthropic-ai/sdk/resources/messages/messages";
import type { AgentLLMAction, AgentResponse } from "@repo/shared";
import { asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { jsonrepair } from "jsonrepair";
import { z } from "zod";
import { db } from "../../db";
import { agentMessages } from "../../db/schema";
import { validateEnv } from "../../env";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import type { EmitActionContext } from "./emit-action";
import { emitAction } from "./emit-action";
import { buildTurnFeedback } from "./feedback";
import { buildDynamicSystemBlock, buildMessages, buildStaticSystemBlock } from "./prompt";
import { agentResponseSchema } from "./schema";

const MAX_TURNS = 20;
const MAX_TOKENS = 4096;

// Request body schema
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

interface TurnResult {
  finalOutput: AgentResponse | undefined;
  messageTexts: string[];
  extraTexts: string[];
}

/**
 * Parse AgentResponse from raw LLM text.
 * Uses jsonrepair to fix malformed JSON from LLMs.
 */
function parseResponse(rawText: string): AgentResponse | undefined {
  // Extract JSON-like content from markdown code blocks if present
  const codeBlockMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)```/);
  const textToParse = codeBlockMatch ? codeBlockMatch[1] : rawText;

  try {
    const repaired = jsonrepair(textToParse);
    const parsed = JSON.parse(repaired);
    if (typeof parsed.actions === "string") {
      try {
        parsed.actions = JSON.parse(jsonrepair(parsed.actions));
      } catch {
        // nested repair failed
      }
    }
    const result = agentResponseSchema.safeParse(parsed);
    if (result.success) return result.data;
  } catch {
    // try array extraction
  }

  // Fallback: extract the actions array directly
  try {
    const arrayStart = rawText.indexOf("[");
    const arrayEnd = rawText.lastIndexOf("]");
    if (arrayStart !== -1 && arrayEnd > arrayStart) {
      const repaired = jsonrepair(rawText.slice(arrayStart, arrayEnd + 1));
      const actions = JSON.parse(repaired);
      if (Array.isArray(actions)) {
        const doneMatch = rawText.match(/"done"\s*:\s*(true|false)/);
        const done = doneMatch ? (doneMatch[1] === "false" ? false : undefined) : undefined;
        const result = agentResponseSchema.safeParse({ actions, done });
        if (result.success) return result.data;
      }
    }
  } catch {
    // give up
  }

  return undefined;
}

/**
 * Execute a single LLM turn: collect full response via Anthropic Vertex SDK,
 * parse into structured actions, then emit message_delta + action events via SSE.
 */
async function streamAndEmitTurn(
  client: Anthropic,
  modelName: string,
  systemBlocks: TextBlockParam[],
  turnMessages: Array<{ role: "user" | "assistant"; content: string }>,
  stream: SSEStream,
  ctx: EmitActionContext,
): Promise<TurnResult> {
  const extraMessageTexts: string[] = [];
  const turnCtx: EmitActionContext = { ...ctx, extraMessageTexts };

  // Collect full LLM response (structured JSON output)
  let fullText = "";
  const messageStream = client.messages.stream({
    model: modelName,
    max_tokens: MAX_TOKENS,
    system: systemBlocks,
    messages: turnMessages,
  });

  for await (const event of messageStream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      fullText += event.delta.text;
    }
  }

  // Parse the full response into structured actions
  console.log("[Agent] LLM raw output:", fullText.slice(0, 1000));
  const final = parseResponse(fullText);
  if (!final) {
    console.warn("[Agent] Parse FAILED. Raw text:", fullText.slice(0, 500));
    // Send raw text as a message if parse fails
    if (fullText) {
      await stream.writeSSE({
        event: "message_delta",
        data: JSON.stringify({ text: fullText }),
      });
    }
    return {
      finalOutput: undefined,
      messageTexts: fullText ? [fullText] : [],
      extraTexts: [],
    };
  }

  // Emit parsed actions: message_delta for messages, action events for others
  let lastMessageText = "";
  for (const action of final.actions) {
    if (action._type === "message") {
      await stream.writeSSE({
        event: "message_delta",
        data: JSON.stringify({ text: action.text }),
      });
      lastMessageText = action.text;
    } else {
      await emitAction(action, stream, lastMessageText, turnCtx);
      lastMessageText = "";
    }
  }

  const actionTypes = final.actions.map((a) => a._type);
  console.log("[Agent] Parse OK. actions:", actionTypes, "done:", final.done);

  const messageTexts = final.actions
    .filter((a): a is AgentLLMAction & { _type: "message" } => a._type === "message")
    .map((a) => a.text);

  return { finalOutput: final, messageTexts, extraTexts: extraMessageTexts };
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
    return errors.serviceUnavailable(c, "AI agent is not configured (Anthropic API key)");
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
  const modelName = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6";

  const client = new Anthropic({
    apiKey: env.ANTHROPIC_API_KEY,
    baseURL: env.ANTHROPIC_BASE_URL || "https://api.anthropic.com/v1",
  });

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
      let currentMessages = messages;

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

        const shouldStop = !turnResult.finalOutput || turnResult.finalOutput.done !== false;
        console.log(
          `[Agent] === Turn ${turn + 1} end === hasFinalOutput:`,
          !!turnResult.finalOutput,
          "done:",
          turnResult.finalOutput?.done,
          "stopping:",
          shouldStop,
        );
        if (shouldStop || !turnResult.finalOutput) break;

        const feedback = buildTurnFeedback(turnResult.finalOutput.actions, turnResult.extraTexts);
        currentMessages = [
          ...currentMessages,
          { role: "assistant" as const, content: turnResult.messageTexts.join("\n") },
          { role: "user" as const, content: feedback },
        ];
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

export default chatRoute;
