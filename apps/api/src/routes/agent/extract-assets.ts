/**
 * Extract Assets Route
 * POST / — Uses Claude to analyze a script and extract key visual assets
 * (characters, scenes, props) with generation prompts.
 * Returns plain JSON — image generation happens on the frontend.
 * LLM outputs XML, parsed on server into JSON.
 */

import Anthropic from "@anthropic-ai/sdk";
import { getAssetStyle } from "@repo/shared";
import { Hono } from "hono";
import { z } from "zod";
import { env } from "../../env";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import { extractAllTags, getChildText, stripCodeBlock } from "./xml-response-parser";

const requestSchema = z.object({
  projectId: z.string().min(1),
  scriptShapeId: z.string().optional(),
  scriptContent: z.string().min(1),
  scriptTitle: z.string().optional(),
  styleId: z.string().optional(),
});

const extractAssetsRoute = new Hono();

extractAssetsRoute.post("/", async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);

  let body: z.infer<typeof requestSchema>;
  try {
    const raw = await c.req.json();
    const result = requestSchema.safeParse(raw);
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

    const style = body.styleId ? getAssetStyle(body.styleId) : undefined;
    const styleInstruction = style
      ? `\n\n## Visual Style Lock\nIntegrate this exact visual medium and lighting language into every prompt:\n${style.promptSuffix}`
      : "";

    const prompt = `You are a senior production designer preparing visual reference assets from a script. Extract the unique, reusable visual anchors (main characters, key locations, hero props) needed to keep downstream shots consistent.

## Extraction Rules
1. Extract only recurring or narratively pivotal characters, locations, and hero props; deduplicate entries.
2. Keep each asset name concise in the same language as the script.
3. Characters: produce a clean costume-and-likeness reference (age impression, facial cues, hairstyle, exact garment silhouettes and fabrics, neutral three-quarter studio pose, even soft directional light, calm uncluttered backdrop—no dramatic action blur).
4. Scenes: establish spatial architecture, foreground-to-background depth, time of day, light direction, surface materials, and atmosphere without crowding random figures into frame.
5. Props: hero studio/tabletop view highlighting exact form, material finish, wear marks, and readable scale.

## Output XML Format (return XML only)
<assets>
  <asset name="Asset Name" category="character">
    <prompt>Concrete English production prompt (60-100 words), directing physical light, material texture, framing, and restrained color palette. Avoid empty buzzwords like "8k, masterpiece, ultra-detailed".</prompt>
  </asset>
  <asset name="Location Name" category="scene">
    <prompt>...</prompt>
  </asset>
</assets>

## Allowed category values: character / scene / prop${styleInstruction}

Script title: ${body.scriptTitle || "Untitled"}
Script content:
${body.scriptContent}`;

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

    type Asset = { name: string; category: string; prompt: string };
    const assetTags = extractAllTags(xml, "asset");
    const assets: Asset[] = assetTags.map((tag) => ({
      name: tag.attrs.name || "",
      category: tag.attrs.category || "prop",
      prompt: getChildText(tag.content, "prompt"),
    }));

    return ok(c, {
      scriptShapeId: body.scriptShapeId,
      assets,
    });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Asset extraction failed";
    return errors.internal(c, errorMessage);
  }
});

export default extractAssetsRoute;
