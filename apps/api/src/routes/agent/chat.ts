/**
 * Agent Chat Route
 * POST / — SSE streaming endpoint for AI agent conversation
 * Uses <message> XML for chat text + Anthropic tool_use for all actions
 * Delegates the multi-turn loop to agent-runtime.ts
 */

import { agentContextSchema, brandContextSchema } from "@repo/shared";
import { and, asc, desc, eq } from "drizzle-orm";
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
        content: [{ type: "text", content: body.message }],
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

  const dbMessages = await db
    .select({ role: agentMessages.role, content: agentMessages.content })
    .from(agentMessages)
    .where(eq(agentMessages.projectId, body.projectId))
    .orderBy(asc(agentMessages.createdAt));

  const chatHistory = dbMessages.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));

  const [userMessage] = await db
    .insert(agentMessages)
    .values({
      projectId: body.projectId,
      userId: session.user.id,
      role: "user",
      content: [{ type: "text", content: body.message }],
    })
    .returning({ id: agentMessages.id });

  const brandContext = body.brandContext ?? (await loadServerBrandContext(body.projectId));
  const moodboardContext = body.moodboardId
    ? await loadMoodboardContext(session.user.id, body.moodboardId)
    : null;
  if (body.moodboardId && !moodboardContext) {
    return errors.notFound(c, "Moodboard not found");
  }
  const recentSteps = await loadRecentAgentStepSummaries(body.projectId, session.user.id);
  const dynamicContext = buildBudgetedDynamicSystemBlock(
    body.canvasContext,
    brandContext ?? undefined,
    body.generationOverrides,
    {
      recentSteps,
      moodboardContext: moodboardContext ?? undefined,
      referenceImages: body.referenceImages,
    },
  );
  const skillSystemBlock = buildProductSkillSystemBlock(skillRoute);
  const systemBlocks = [
    buildStaticSystemBlock(),
    dynamicContext.block,
    ...(skillSystemBlock ? [skillSystemBlock] : []),
  ];
  const messages = buildMessages(chatHistory, body.message, body.canvasContext);

  const llm = createLLMProvider({ ...env, ANTHROPIC_API_KEY: anthropicApiKey });
  const { client, model: modelName } = llm;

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
      moodboardContext: moodboardContext ?? undefined,
      contextBudget: dynamicContext.budget.telemetry,
    }),
  );
});

export default chatRoute;
