/**
 * Agent Chat Route
 * POST / — SSE streaming endpoint for AI agent conversation
 * Uses <message> XML for chat text + Anthropic tool_use for all actions
 * Delegates the multi-turn loop to agent-runtime.ts
 */

import {
  type AgentContextInput,
  type AgentMessageBrandKitSegment,
  type AgentMessageSegment,
  type BrandContext,
  agentContextSchema,
} from "@repo/shared";
import { and, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { db } from "../../db";
import { agentMessages, agentRuns, agentSteps } from "../../db/schema";
import { env } from "../../env";
import { buildBrandContextForAgent, readBrandBrief } from "../../lib/brand-brief-store";
import { createLLMProvider } from "../../lib/llm-provider";
import { appLogger } from "../../lib/logger";
import { getSessionOrMock } from "../../lib/mock-session";
import { loadMoodboardContext } from "../../lib/moodboard-context";
import { AGENT_CHAT_LIMIT, checkRateLimit, getAgentChatRateLimitKey } from "../../lib/rate-limit";
import { errors } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import { writeSessionLog } from "./agent-logger";
import { runAgentRuntime, writeAgentEvent } from "./agent-runtime";
import type { ContextBudgetTelemetry } from "./context-budget";
import { loadRecentGenerationTaskSummaries } from "./generation-task-context";
import { loadRecentAgentMessageHistory } from "./message-history";
import { prepareProjectMemory } from "./project-memory";
import {
  type AgentRecentStepSummary,
  buildBudgetedDynamicSystemBlock,
  buildMessages,
  buildStaticSystemBlock,
} from "./prompt";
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
  moodboardId: z.string().uuid().optional(),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

const chatRoute = new Hono();
const chatLogger = appLogger.child({ component: "agent-chat-route" });

async function loadServerBrandApplication(projectId: string) {
  const brief = await readBrandBrief(projectId);
  const context = buildBrandContextForAgent(brief);
  if (!context) return null;
  if (!brief?.brandKitId) {
    throw new Error("Loaded Brand Context is missing its Brand Kit ID");
  }

  const snapshot: AgentMessageBrandKitSegment = {
    type: "brand_kit",
    status: "applied",
    brandKitId: brief.brandKitId,
    brandNameAtGeneration: context.brandName,
  };
  return { context, snapshot };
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
    toolNames: extractStepToolNames(row.responseContent),
  }));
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

  const skillRoute = routeProductSkill({
    message: body.message,
    selectedSkillId: body.selectedSkillId,
  });
  if (skillRoute.kind === "needs_choice") {
    const startedAt = new Date().toISOString();
    const startMs = performance.now();
    const [userMessage] = await db
      .insert(agentMessages)
      .values({
        projectId: body.projectId,
        userId: session.user.id,
        role: "user",
        content: buildUserMessageContent(body),
      })
      .returning({ id: agentMessages.id });

    const [agentRun] = await db
      .insert(agentRuns)
      .values({
        projectId: body.projectId,
        userId: session.user.id,
        status: "completed",
        userMessageId: userMessage.id,
        selectedSkillId: null,
        model: "skill-router",
      })
      .returning({ id: agentRuns.id });

    await writeAgentEvent(agentRun.id, body.projectId, session.user.id, "text_segment", {
      role: "user",
      text: body.message,
    });
    const choiceMessage = buildProductSkillChoiceMessage(skillRoute);
    await db.insert(agentMessages).values({
      projectId: body.projectId,
      userId: session.user.id,
      role: "assistant",
      content: [{ type: "text", content: choiceMessage }],
    });
    await writeAgentEvent(agentRun.id, body.projectId, session.user.id, "text_segment", {
      role: "assistant",
      text: choiceMessage,
    });
    writeSessionLog({
      sessionId: body.projectId,
      projectId: body.projectId,
      userId: session.user.id,
      runId: agentRun.id,
      userMessageId: userMessage.id,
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

  const anthropicApiKey = process.env.ANTHROPIC_API_KEY ?? env.ANTHROPIC_API_KEY;
  if (!anthropicApiKey) {
    return errors.serviceUnavailable(c, "AI agent is not configured (no ANTHROPIC_API_KEY)");
  }

  const llm = createLLMProvider({ ...env, ANTHROPIC_API_KEY: anthropicApiKey });
  const { client, model: modelName } = llm;
  const dbMessages = await loadRecentAgentMessageHistory(body.projectId);
  const chatHistory = dbMessages.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));
  const preparedMemory = await prepareProjectMemory({
    projectId: body.projectId,
    userId: session.user.id,
    client,
    model: modelName,
  }).catch((error) => {
    chatLogger.warn({ err: error, projectId: body.projectId }, "failed to prepare project memory");
    return {
      memory: null,
      telemetry: {
        revision: 0,
        chars: 0,
        compactionAttempted: true,
        compactionSucceeded: false,
        compactedMessageCount: 0,
      },
    };
  });

  let brandApplication: {
    context: BrandContext;
    snapshot: AgentMessageBrandKitSegment;
  } | null;
  try {
    brandApplication = await loadServerBrandApplication(body.projectId);
  } catch (error) {
    chatLogger.error({ err: error, projectId: body.projectId }, "failed to load Brand Kit");
    return errors.internal(c, "Failed to load Brand Kit");
  }
  const brandContext = brandApplication?.context ?? null;

  const [userMessage] = await db
    .insert(agentMessages)
    .values({
      projectId: body.projectId,
      userId: session.user.id,
      role: "user",
      content: buildUserMessageContent(body),
    })
    .returning({ id: agentMessages.id });

  const moodboardContext = body.moodboardId
    ? await loadMoodboardContext(session.user.id, body.moodboardId)
    : null;
  if (body.moodboardId && !moodboardContext) {
    return errors.notFound(c, "Moodboard not found");
  }
  const [recentSteps, taskSummaries] = await Promise.all([
    loadRecentAgentStepSummaries(body.projectId, session.user.id),
    loadRecentGenerationTaskSummaries(body.projectId, session.user.id),
  ]);
  const dynamicContext = buildBudgetedDynamicSystemBlock(
    body.canvasContext,
    brandContext ?? undefined,
    body.generationOverrides,
    {
      recentSteps,
      taskSummaries,
      moodboardContext: moodboardContext ?? undefined,
      referenceImages: body.referenceImages,
      projectMemory: preparedMemory.memory?.content,
    },
  );
  const messages = buildMessages(chatHistory, body.message, body.canvasContext);
  const contextBudget: ContextBudgetTelemetry = {
    ...dynamicContext.budget.telemetry,
    recentHistoryMessageCount: Math.max(0, messages.length - 1),
    projectMemoryRevision: preparedMemory.telemetry.revision,
    projectMemoryChars: preparedMemory.telemetry.chars,
    projectMemoryCompactionAttempted: preparedMemory.telemetry.compactionAttempted,
    projectMemoryCompactionSucceeded: preparedMemory.telemetry.compactionSucceeded,
    projectMemoryCompactedMessageCount: preparedMemory.telemetry.compactedMessageCount,
  };
  const skillSystemBlock = buildProductSkillSystemBlock(skillRoute);
  const systemBlocks = [
    buildStaticSystemBlock(),
    dynamicContext.block,
    ...(skillSystemBlock ? [skillSystemBlock] : []),
  ];

  const [agentRun] = await db
    .insert(agentRuns)
    .values({
      projectId: body.projectId,
      userId: session.user.id,
      status: "running",
      userMessageId: userMessage.id,
      selectedSkillId: skillRoute.skill?.id ?? null,
      model: modelName,
    })
    .returning({ id: agentRuns.id });

  await writeAgentEvent(agentRun.id, body.projectId, session.user.id, "text_segment", {
    role: "user",
    text: body.message,
  });

  const agentTools = buildAgentTools();

  return streamSSE(c, (stream) =>
    runAgentRuntime({
      stream,
      client,
      modelName,
      systemBlocks,
      initialMessages: messages.map((message) => ({ ...message })),
      tools: agentTools,
      runId: agentRun.id,
      userMessageId: userMessage.id,
      projectId: body.projectId,
      userId: session.user.id,
      userMessage: body.message,
      aiService: c.var.aiService,
      generationOverrides: body.generationOverrides,
      referenceImages: body.referenceImages,
      brandContext: brandContext ?? undefined,
      brandKitSnapshot: brandApplication?.snapshot,
      moodboardContext: moodboardContext ?? undefined,
      contextBudget,
    }),
  );
});

export default chatRoute;
