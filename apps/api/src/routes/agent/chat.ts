/**
 * Agent Chat Route
 * POST / — SSE streaming endpoint for AI agent conversation
 * Streams structured actions via partialOutputStream
 */

import { createAnthropic } from "@ai-sdk/anthropic";
import type { AgentAction, AgentResponse } from "@repo/shared";
import { Output, streamText } from "ai";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import { buildMessages, buildSystemPrompt } from "./prompt";
import { agentResponseSchema } from "./schema";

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
  chatHistory: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string(),
    }),
  ),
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

  // Build prompt
  const systemPrompt = buildSystemPrompt(body.canvasContext);
  const messages = buildMessages(body.chatHistory, body.message, body.canvasContext);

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

      const resolved = await result;
      type PartialResponse = {
        actions?: Array<Partial<AgentAction> & { _type?: string; text?: string }>;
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
          if (action._type === "message") {
            // Send final delta for this message action
            const text = action.text || "";
            if (text.length > lastMessageText.length) {
              await stream.writeSSE({
                event: "message_delta",
                data: JSON.stringify({ text: text.slice(lastMessageText.length) }),
              });
            }
            lastMessageText = "";
          } else {
            await stream.writeSSE({
              event: "action",
              data: JSON.stringify(action),
            });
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
          const action = final.actions[i] as AgentAction;
          if (action._type === "message") {
            const text = action.text;
            if (text.length > lastMessageText.length) {
              await stream.writeSSE({
                event: "message_delta",
                data: JSON.stringify({ text: text.slice(lastMessageText.length) }),
              });
            }
            lastMessageText = "";
          } else {
            await stream.writeSSE({
              event: "action",
              data: JSON.stringify(action),
            });
          }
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

export default chatRoute;
