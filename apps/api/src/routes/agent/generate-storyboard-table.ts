/**
 * Generate Storyboard Table Route
 * POST / — Parses a script into storyboard table rows using Claude.
 * Returns plain JSON (no SSE streaming).
 * LLM outputs XML, parsed on server into JSON.
 */

import Anthropic from "@anthropic-ai/sdk";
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
});

const generateStoryboardTableRoute = new Hono();

generateStoryboardTableRoute.post("/", async (c) => {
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

    const prompt = `You are a film director and storyboard supervisor breaking a script into shootable video scenes.

## Scene Splitting Constraints (Critical)
1. Each scene (one storyboard table) maps to a single video generation block with **total duration ≤ 15 seconds**.
2. If the script spans more than 15 seconds, split cleanly at natural dramatic beats or location shifts into multiple scenes.
3. Match the language of the input script for all human-readable fields (scene names, row names, cameraWork, soundEffect, dialogue, visual).

## Timeline & Physical Motion Rules
- Every scene timeline starts at 0:00 and ends at ≤ 0:15.
- Shots must be strictly contiguous with zero gaps or overlaps (e.g., 0:00-0:04, 0:04-0:08, 0:08-0:13).
- Respect real video-model motion density: at most **1 clear physical action per 2.5–3 seconds** per shot. Never cram multiple complex actions or rapid cuts into one 3-second shot.
- Maintain spatial, wardrobe, and lighting continuity between consecutive shots in the same scene.

## Output XML Format (return XML only)
<scenes>
  <scene name="Scene Name">
    <row name="Shot Label" timeRange="0:00-0:05" shotType="wide">
      <cameraWork>Concrete camera movement (e.g., locked frame, slow dolly-in, lateral track)</cameraWork>
      <soundEffect>Concrete ambient or foley sound; empty if silent</soundEffect>
      <dialogue>Exact spoken line or voiceover; empty if none</dialogue>
      <visual>Shootable director note (2-3 sentences): framing, single physical beat, directional lighting, surface atmosphere.</visual>
    </row>
  </scene>
</scenes>

## Field Rules
- shotType attribute: strictly one of close-up / medium / wide / aerial / pov / over-shoulder
- timeRange attribute: "M:SS-M:SS"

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

    type Row = {
      name: string;
      timeRange: string;
      shotType: string;
      cameraWork: string;
      soundEffect: string;
      dialogue: string;
      scene: string;
    };
    type Scene = { name: string; rows: Row[] };

    const sceneTags = extractAllTags(xml, "scene");
    const scenes: Scene[] = sceneTags.map((sceneTag) => {
      const rowTags = extractAllTags(sceneTag.content, "row");
      const rows: Row[] = rowTags.map((rowTag) => ({
        name: rowTag.attrs.name || "",
        timeRange: rowTag.attrs.timeRange || "",
        shotType: rowTag.attrs.shotType || "medium",
        cameraWork: getChildText(rowTag.content, "cameraWork"),
        soundEffect: getChildText(rowTag.content, "soundEffect"),
        dialogue: getChildText(rowTag.content, "dialogue"),
        scene: getChildText(rowTag.content, "visual"),
      }));
      return { name: sceneTag.attrs.name || "未命名场景", rows };
    });

    // Fallback: if no scenes parsed, return empty
    if (scenes.length === 0) {
      return ok(c, {
        scriptShapeId: body.scriptShapeId,
        scriptTitle: body.scriptTitle,
        scenes: [{ name: body.scriptTitle || "场景一", rows: [] }],
      });
    }

    return ok(c, {
      scriptShapeId: body.scriptShapeId,
      scriptTitle: body.scriptTitle,
      scenes,
    });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Storyboard table generation failed";
    return errors.internal(c, errorMessage);
  }
});

export default generateStoryboardTableRoute;
