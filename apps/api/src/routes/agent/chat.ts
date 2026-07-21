/**
 * Agent Chat Route
 * POST / — SSE streaming endpoint for AI agent conversation
 * Uses <message> XML for visible text plus provider-neutral model tools for actions.
 * Delegates the multi-turn loop to agent-runtime.ts
 */

import {
  type AgentContextInput,
  type AgentMessageSegment,
  agentContextSchema,
  brandContextSchema,
} from "@repo/shared";
import { and, asc, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { db } from "../../db";
import { agentMessages, agentRuns, agentSteps } from "../../db/schema";
import { env } from "../../env";
import { createAgentModelAdapter } from "../../lib/agent-model/factory";
import type { AgentModelAdapter } from "../../lib/agent-model/types";
import { buildBrandContextForAgent, readBrandBrief } from "../../lib/brand-brief-store";
import { appLogger } from "../../lib/logger";
import { getSessionOrMock } from "../../lib/mock-session";
import { loadMoodboardContext } from "../../lib/moodboard-context";
import { AGENT_CHAT_LIMIT, checkRateLimit, getAgentChatRateLimitKey } from "../../lib/rate-limit";
import { errors } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import { writeSessionLog } from "./agent-logger";
import { startAgentRun } from "./agent-run-persistence";
import { runAgentRuntime } from "./agent-runtime";
import { buildAgentSessionRequest } from "./model-request";
import type { AgentRecentStepSummary } from "./prompt";
import {
  buildProductSkillChoiceMessage,
  buildProductSkillSystemBlock,
  routeProductSkill,
} from "./skill-runtime";
import { buildAgentTools } from "./tools";

const generationOverridesSchema = z
  .object({
    imageModelId: z.string().optional(),
    videoModelId: z.string().optional(),
  })
  .optional();

const chatRequestSchema = z.object({
  projectId: z.string().min(1),
  message: z.string().min(1).max(10000),
  canvasContext: agentContextSchema,
  selectedSkillId: z.string().min(1).optional(),
  generationOverrides: generationOverridesSchema,
  referenceImages: z.array(z.string().min(1)).max(14).optional(),
  brandContext: brandContextSchema.optional(),
  moodboardId: z.string().uuid().optional(),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

const chatRoute = new Hono();
const chatLogger = appLogger.child({ component: "agent-chat-route" });

async function loadServerBrandContext(projectId: string) {
  try {
    return buildBrandContextForAgent(await readBrandBrief(projectId));
  } catch (error) {
    chatLogger.warn({ err: error, projectId }, "failed to load brand brief for agent");
    return null;
  }
}

async function loadRecentAgentStepSummaries(
  projectId: string,
  userId: string,
): Promise<AgentRecentStepSummary[]> {
  const rows = await db
    .select({
      turnIndex: agentSteps.turnIndex,
      stopReason: agentSteps.stopReason,
      responseContent: agentSteps.responseContent,
    })
    .from(agentSteps)
    .innerJoin(agentRuns, eq(agentSteps.runId, agentRuns.id))
    .where(and(eq(agentRuns.projectId, projectId), eq(agentRuns.userId, userId)))
    .orderBy(desc(agentSteps.createdAt))
    .limit(8);

  return rows.reverse().map((row) => ({
    turnIndex: row.turnIndex,
    stopReason: row.stopReason,
    summary: summarizeStepResponse(row.responseContent),
    toolNames: extractStepToolNames(row.responseContent),
  }));
}

function summarizeStepResponse(responseContent: unknown): string {
  const record = toRecord(responseContent);
  const messageTexts = Array.isArray(record.messageTexts)
    ? record.messageTexts.filter((text): text is string => typeof text === "string")
    : [];
  if (messageTexts.length > 0) return messageTexts.join(" ").slice(0, 240);
  if (typeof record.rawText !== "string") return "";
  return record.rawText
    .replace(/<\/?[a-z_]+[^>]*>/gi, "")
    .trim()
    .slice(0, 240);
}

function extractStepToolNames(responseContent: unknown): string[] {
  const record = toRecord(responseContent);
  if (!Array.isArray(record.toolUseBlocks)) return [];
  return record.toolUseBlocks
    .map((tool) => toRecord(tool).name)
    .filter((name): name is string => typeof name === "string" && name.length > 0);
}

function toRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

type AgentMessageReferencesSegment = Extract<AgentMessageSegment, { type: "references" }>;
type AgentMessageReferenceItem = AgentMessageReferencesSegment["items"][number];

function buildUserMessageContent(input: {
  message: string;
  referenceImages?: string[];
  canvasContext: AgentContextInput;
}): AgentMessageSegment[] {
  const content: AgentMessageSegment[] = [{ type: "text", content: input.message }];
  const referenceItems = buildUserReferenceItems(input.referenceImages, input.canvasContext);
  if (referenceItems.length > 0) {
    content.push({ type: "references", items: referenceItems });
  }
  return content;
}

function buildUserReferenceItems(
  referenceImages: string[] | undefined,
  canvasContext: AgentContextInput,
): AgentMessageReferenceItem[] {
  const items: AgentMessageReferenceItem[] = [];
  const seenUrls = new Set<string>();
  const seenIds = new Set<string>();

  for (const [index, url] of (referenceImages ?? []).entries()) {
    if (seenUrls.has(url)) continue;
    const item = {
      id: `attached:${index + 1}`,
      source: "attached" as const,
      mediaType: "image" as const,
      url,
      label: `Reference ${index + 1}`,
    };
    items.push(item);
    seenUrls.add(url);
    seenIds.add(item.id);
  }

  const selectedSet = new Set(canvasContext.selectedShapeIds);
  for (const shape of canvasContext.shapes) {
    if (!selectedSet.has(shape.id)) continue;
    if (shape.type !== "image" && shape.type !== "video") continue;

    const props = toRecord(shape.props);
    const url = pickString(props.assetUrl, props.videoUrl, props.sourceVideoUrl);
    if (url && seenUrls.has(url)) continue;
    const id = shape.id;
    if (seenIds.has(id)) continue;

    const mediaType =
      props.mediaType === "video" || shape.type === "video"
        ? ("video" as const)
        : ("image" as const);
    items.push({
      id,
      source: "selected_shape",
      mediaType,
      shapeId: shape.id,
      ...(url ? { url } : {}),
      label: shape.type,
    });
    if (url) seenUrls.add(url);
    seenIds.add(id);
  }

  return items.slice(0, 16);
}

function pickString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.length > 0);
}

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

  const moodboardContext = body.moodboardId
    ? await loadMoodboardContext(session.user.id, body.moodboardId)
    : null;
  if (body.moodboardId && !moodboardContext) {
    return errors.notFound(c, "Moodboard not found");
  }

  const skillRoute = routeProductSkill({
    message: body.message,
    selectedSkillId: body.selectedSkillId,
  });
  if (skillRoute.kind === "needs_choice") {
    const startedAt = new Date().toISOString();
    const startMs = performance.now();
    const choiceMessage = buildProductSkillChoiceMessage(skillRoute);
    const { runId, userMessageId } = await startAgentRun({
      projectId: body.projectId,
      userId: session.user.id,
      model: "skill-router",
      selectedSkillId: null,
      userMessage: {
        text: body.message,
        content: buildUserMessageContent(body),
      },
      assistantCompletion: {
        text: choiceMessage,
        content: [{ type: "text", content: choiceMessage }],
      },
    });
    writeSessionLog({
      sessionId: body.projectId,
      projectId: body.projectId,
      userId: session.user.id,
      runId,
      userMessageId,
      startedAt,
      finishedAt: new Date().toISOString(),
      userMessage: body.message,
      model: "skill-router",
      status: "completed",
      totalTurns: 0,
      totalDurationMs: performance.now() - startMs,
      finalMessageTexts: [choiceMessage],
      turns: [],
    });

    return streamSSE(c, async (stream) => {
      await stream.writeSSE({ event: "text_segment_start", data: JSON.stringify({}) });
      await stream.writeSSE({
        event: "message_delta",
        data: JSON.stringify({ text: choiceMessage }),
      });
      await stream.writeSSE({ event: "text_segment_end", data: JSON.stringify({}) });
      await stream.writeSSE({ event: "done", data: JSON.stringify({}) });
    });
  }

  let adapter: AgentModelAdapter;
  try {
    adapter = createAgentModelAdapter(env);
  } catch (error) {
    chatLogger.warn({ err: error }, "agent model is not configured");
    return errors.serviceUnavailable(c, "AI agent is not configured");
  }

  const dbMessages = await db
    .select({ role: agentMessages.role, content: agentMessages.content })
    .from(agentMessages)
    .where(eq(agentMessages.projectId, body.projectId))
    .orderBy(asc(agentMessages.createdAt), asc(agentMessages.id));

  const chatHistory = dbMessages.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));

  const brandContext = body.brandContext ?? (await loadServerBrandContext(body.projectId));
  const recentSteps = await loadRecentAgentStepSummaries(body.projectId, session.user.id);
  const skillSystemBlock = buildProductSkillSystemBlock(skillRoute);
  const agentTools = await buildAgentTools();
  const { request: modelRequest, contextBudget } = buildAgentSessionRequest({
    chatHistory,
    currentMessage: body.message,
    canvasContext: body.canvasContext,
    tools: agentTools,
    brandContext: brandContext ?? undefined,
    modelPreferences: body.generationOverrides,
    recentSteps,
    moodboardContext: moodboardContext ?? undefined,
    referenceImages: body.referenceImages,
    additionalSystemBlocks: skillSystemBlock ? [skillSystemBlock] : undefined,
  });
  const { runId, userMessageId } = await startAgentRun({
    projectId: body.projectId,
    userId: session.user.id,
    model: adapter.identity.model,
    selectedSkillId: skillRoute.skill?.id ?? null,
    userMessage: {
      text: body.message,
      content: buildUserMessageContent(body),
    },
  });

  return streamSSE(c, (stream) =>
    runAgentRuntime({
      stream,
      adapter,
      request: modelRequest,
      runId,
      userMessageId,
      projectId: body.projectId,
      userId: session.user.id,
      userMessage: body.message,
      aiService: c.var.aiService,
      generationOverrides: body.generationOverrides,
      referenceImages: body.referenceImages,
      brandContext: brandContext ?? undefined,
      moodboardContext: moodboardContext ?? undefined,
      contextBudget,
    }),
  );
});

export default chatRoute;
