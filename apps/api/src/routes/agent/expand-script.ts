/**
 * Expand Script Route
 * POST / — Takes a brief story outline and expands it into a full screenplay.
 */

import Anthropic from "@anthropic-ai/sdk";
import { Hono } from "hono";
import { z } from "zod";
import { env } from "../../env";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";

const expandScriptRequestSchema = z.object({
  projectId: z.string().min(1),
  scriptContent: z.string().min(1),
  scriptTitle: z.string().optional(),
});

const expandScriptRoute = new Hono();

expandScriptRoute.post("/", async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);

  let body: z.infer<typeof expandScriptRequestSchema>;
  try {
    const raw = await c.req.json();
    const result = expandScriptRequestSchema.safeParse(raw);
    if (!result.success) return errors.badRequest(c, "Invalid request body", result.error.issues);
    body = result.data;
  } catch {
    return errors.badRequest(c, "Invalid JSON body");
  }

  const { error } = await verifyProjectAccess(c, body.projectId, session.user.id);
  if (error) return error;

  if (!env.ANTHROPIC_API_KEY) {
    return errors.serviceUnavailable(c, "AI agent is not configured");
  }

  try {
    const client = new Anthropic({
      apiKey: env.ANTHROPIC_API_KEY,
      baseURL: env.ANTHROPIC_BASE_URL || "https://api.anthropic.com/v1",
    });

    const prompt = `You are a senior screenwriter and visual storyteller. Expand the story outline below into a production-ready narrative script.

Requirements:
1. Match the language of the source script exactly (e.g., write in Chinese if the source is Chinese, English if English).
2. Preserve all core plot beats, characters, and tone from the original outline.
3. Write filmable, sensory scene descriptions: concrete locations, time of day, directional light, weather, and tactile surfaces rather than abstract summaries.
4. Show emotion through observable physical action, posture, micro-expressions, and pacing—avoid explaining feelings directly.
5. Write subtext-rich dialogue that reflects each character's voice and relationship.
6. Build clean visual transitions between scenes so the script translates naturally into storyboard frames.

Output format: Return only the expanded script in clean Markdown (scene headings, bold character cues, dividers). Do not include commentary or meta notes.

${body.scriptTitle ? `Title: ${body.scriptTitle}\n` : ""}
Source outline:
${body.scriptContent}`;

    const message = await client.messages.create({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6",
      max_tokens: 8192,
      messages: [{ role: "user", content: prompt }],
    });

    const expandedText = message.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");

    return ok(c, { expandedScript: expandedText });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Script expansion failed";
    return errors.internal(c, errorMessage);
  }
});

export default expandScriptRoute;
