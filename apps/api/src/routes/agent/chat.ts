import { assertMediaResourceAccess, collectMediaReferences } from "../../lib/media-resource-access";
/**
 * Agent Chat Route
 * POST / — SSE streaming endpoint for AI agent conversation
 * Uses <message> XML for visible text plus provider-neutral model tools for actions.
 * Delegates the multi-turn loop to agent-runtime.ts
 */

import { randomUUID } from "node:crypto";
import {
  type AgentMessageBrandKitSegment,
  type AgentMessageSegment,
  agentComposerContentSchema,
  agentContextSchema,
  agentGenerationOverridesSchema,
  agentRunDoneSchema,
  type BrandContext,
  MAX_AGENT_COMPOSER_REFERENCES,
  mediaReferenceSchema,
} from "@repo/shared";
import { and, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { db } from "../../db";
import { agentRunInputs, agentRuns, agentSteps } from "../../db/schema";
import { env } from "../../env";
import { resolveAgentImageDataUrl } from "../../lib/agent-image-resolver";
import { createAgentModelAdapter } from "../../lib/agent-model/factory";
import type { AgentModelAdapter } from "../../lib/agent-model/types";
import { buildBrandContextForAgent, readBrandBrief } from "../../lib/brand-brief-store";
import { appLogger } from "../../lib/logger";
import { getSessionOrMock } from "../../lib/mock-session";
import { loadMoodboardContext } from "../../lib/moodboard-context";
import { AGENT_CHAT_LIMIT, checkRateLimit, getAgentChatRateLimitKey } from "../../lib/rate-limit";
import { errors, ok } from "../../lib/response";
import { needsGenerationClearance } from "../../middleware/generation-clearance";
import { verifyProjectAccess } from "../ai-images/helpers";
import { type AgentRequestSnapshotRef, storeAgentRequestSnapshot } from "./agent-log-store";
import { writeSessionLog } from "./agent-logger";
import { createAgentQuestionLifecycle, questionClearance } from "./agent-question-context";
import { finalizeAgentRun, startAgentRun } from "./agent-run-persistence";
import { runAgentRuntime } from "./agent-runtime";
import { createAgentSteeringController } from "./agent-steering-controller";
import { boardLogoInput } from "./brand-board-spec";
import type { ContextBudgetTelemetry } from "./context-budget";
import { briaDecompositionInformation, isBriaInformationQuestion } from "./decompose-intent";
import { loadRecentGenerationTaskContext } from "./generation-task-context";
import {
  AGENT_V2_MODELS,
  createMastraModel,
  type MastraModelConfig,
  resolveAgentRuntimeSelection,
} from "./mastra-model";
import { runMastraAgentRuntime } from "./mastra-runtime";
import { loadRecentAgentMessageHistory } from "./message-history";
import { buildAgentSessionRequest } from "./model-request";
import { prepareProjectMemory } from "./project-memory";
import type { AgentRecentStepSummary } from "./prompt";
import { availableImageReferences, buildConversationReferenceCatalog } from "./prompt-messages";
import { loadAgentSkillVersion } from "./skill-history";
import { getProductSkillMetadata } from "./skill-registry";
import {
  buildProductSkillChoiceMessage,
  buildProductSkillSystemBlock,
  routeProductSkill,
} from "./skill-runtime";
import { buildAgentTools } from "./tools";
import { normalizeUserMessage } from "./user-message-content";
import { includeAgentWebResearch } from "./web-research";

const chatRequestSchema = z
  .object({
    projectId: z.string().min(1),
    message: z.string().max(10_000).optional(),
    content: agentComposerContentSchema.optional(),
    canvasContext: agentContextSchema,
    selectedSkillId: z.string().min(1).max(64).optional(),
    clientSubmissionId: z.guid().optional(),
    selectedSkillVersion: z.string().min(1).max(128).optional(),
    generationOverrides: agentGenerationOverridesSchema.optional(),
    referenceImages: z.array(mediaReferenceSchema).max(MAX_AGENT_COMPOSER_REFERENCES).optional(),
    moodboardId: z.guid().optional(),
    agentEngine: z.enum(["legacy", "mastra"]).optional(),
    agentV2Model: z.enum(AGENT_V2_MODELS).optional(),
  })
  .refine((value) => Boolean(value.message?.trim() || value.content), {
    message: "Message or ordered content is required",
  })
  .refine((value) => !value.agentV2Model || value.agentEngine === "mastra", {
    message: "agentV2Model requires the Mastra engine",
  });

type ParsedChatRequest = z.infer<typeof chatRequestSchema>;
export type ChatRequest = Omit<ParsedChatRequest, "message"> & {
  message: string;
  persistedContent: AgentMessageSegment[];
};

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

chatRoute.post("/", async (c) => {
  const requestReceivedAt = performance.now();
  const requestSignal = c.req.raw.signal;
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
    const capsuleId = result.data.content?.find((segment) => segment.type === "skill")?.skillId;
    if (capsuleId && result.data.selectedSkillId && capsuleId !== result.data.selectedSkillId) {
      return errors.badRequest(c, "Conflicting Skill selections");
    }
    const normalized = normalizeUserMessage(result.data);
    if (!normalized.message || normalized.message.length > 10_000) {
      return errors.badRequest(c, "Message content must be between 1 and 10000 characters");
    }
    body = {
      ...result.data,
      selectedSkillId: capsuleId ?? result.data.selectedSkillId,
      message: normalized.message,
      referenceImages: normalized.referenceImages,
      persistedContent: normalized.persistedContent,
    };
  } catch {
    return errors.badRequest(c, "Invalid JSON body");
  }

  const { error } = await verifyProjectAccess(c, body.projectId, session.user.id);
  if (error) return error;

  // Reconcile an accepted request before model setup, compaction, or diagnostic uploads.
  if (body.clientSubmissionId) {
    const [existing] = await db
      .select({ runId: agentRuns.id })
      .from(agentRuns)
      .where(
        and(
          eq(agentRuns.userId, session.user.id),
          eq(agentRuns.projectId, body.projectId),
          eq(agentRuns.clientSubmissionId, body.clientSubmissionId),
        ),
      );
    if (existing) return ok(c, { runId: existing.runId, duplicate: true });
    const [acceptedSteer] = await db
      .select({ runId: agentRunInputs.runId })
      .from(agentRunInputs)
      .where(
        and(
          eq(agentRunInputs.userId, session.user.id),
          eq(agentRunInputs.projectId, body.projectId),
          eq(agentRunInputs.clientSubmissionId, body.clientSubmissionId),
        ),
      );
    if (acceptedSteer) return ok(c, { runId: acceptedSteer.runId, duplicate: true });
  }

  try {
    await assertMediaResourceAccess(session.user.id, [
      ...(body.referenceImages ?? []),
      ...collectMediaReferences(body.canvasContext),
    ]);
  } catch {
    return errors.forbidden(
      c,
      "Reference images must be confirmed resources accessible to this account",
    );
  }

  const moodboardContext = body.moodboardId
    ? await loadMoodboardContext(session.user.id, body.moodboardId)
    : null;
  if (body.moodboardId && !moodboardContext) {
    return errors.notFound(c, "Moodboard not found");
  }

  const retrySkill =
    body.selectedSkillVersion && body.selectedSkillId
      ? await loadAgentSkillVersion(
          body.projectId,
          session.user.id,
          body.selectedSkillId,
          body.selectedSkillVersion,
        )
      : undefined;
  if (body.selectedSkillVersion && !retrySkill)
    return errors.badRequest(c, "Skill version is not available in this project's history");

  const skillRoute = routeProductSkill({
    message: body.message,
    selectedSkillId: body.selectedSkillId,
    ...(retrySkill ? { skills: [retrySkill] } : {}),
  });
  if (skillRoute.skill) {
    const skillSegment: AgentMessageSegment = {
      type: "skill",
      skill: getProductSkillMetadata([skillRoute.skill])[0]!,
      source: "user_selected",
    };
    if (body.persistedContent.some((segment) => segment.type === "skill")) {
      body.persistedContent = body.persistedContent.map((segment) =>
        segment.type === "skill" ? skillSegment : segment,
      );
    } else body.persistedContent.push(skillSegment);
  }
  const completeWithText = async (model: string, text: string) => {
    const startedAt = new Date().toISOString();
    const startMs = performance.now();
    const started = await startAgentRun({
      projectId: body.projectId,
      userId: session.user.id,
      model,
      requestId: c.var.requestId,
      clientSubmissionId: body.clientSubmissionId,
      selectedSkillId: skillRoute.skill?.id ?? null,
      skillSnapshot: skillRoute.skill,
      userMessage: {
        text: body.message,
        content: body.persistedContent,
      },
      assistantCompletion: {
        text,
        content: [{ type: "text", content: text }],
      },
    });
    if (started.duplicate) return ok(c, { runId: started.runId, duplicate: true });
    const { runId, userMessageId } = started;
    c.header("X-Agent-Run-Id", runId);
    writeSessionLog({
      sessionId: body.projectId,
      projectId: body.projectId,
      userId: session.user.id,
      runId,
      userMessageId,
      startedAt,
      finishedAt: new Date().toISOString(),
      userMessage: body.message,
      model,
      status: "completed",
      totalTurns: 0,
      totalDurationMs: performance.now() - startMs,
      finalMessageTexts: [text],
      turns: [],
    });

    return streamSSE(c, async (stream) => {
      await stream.writeSSE({
        event: "run_started",
        data: JSON.stringify({ runId, model }),
      });
      await stream.writeSSE({ event: "text_segment_start", data: JSON.stringify({}) });
      await stream.writeSSE({
        event: "message_delta",
        data: JSON.stringify({ text }),
      });
      await stream.writeSSE({ event: "text_segment_end", data: JSON.stringify({}) });
      await stream.writeSSE({
        event: "done",
        data: JSON.stringify(agentRunDoneSchema.parse({ runId, status: "completed" })),
      });
    });
  };
  if (skillRoute.kind === "needs_choice") {
    return completeWithText("skill-router", buildProductSkillChoiceMessage(skillRoute));
  }

  const questionContext = { userMessage: body.message };
  if (isBriaInformationQuestion(questionContext)) {
    return completeWithText("decomposition-info", briaDecompositionInformation(questionContext));
  }

  let adapter: AgentModelAdapter | null = null;
  let mastraModel: MastraModelConfig | null = null;
  const runtimeSelection = resolveAgentRuntimeSelection(body);
  if (runtimeSelection.engine === "mastra") {
    try {
      mastraModel = createMastraModel(runtimeSelection.model, env, {
        requestId: c.var.requestId,
        resolveImageDataUrl: (url, signal) =>
          resolveAgentImageDataUrl(session.user.id, url, signal, c.var.requestId),
      });
    } catch (error) {
      chatLogger.warn({ err: error }, "Agent V2 model is not configured");
      return errors.serviceUnavailable(
        c,
        runtimeSelection.model === "deepseek-v4-flash-vision"
          ? "DeepSeek Agent is not configured: a non-blank DEEPSEEK_API_KEY is required"
          : "Selected Agent V2 model is not configured",
      );
    }
  } else {
    try {
      adapter = createAgentModelAdapter(env);
    } catch (error) {
      chatLogger.warn({ err: error }, "agent model is not configured");
      return errors.serviceUnavailable(c, "AI agent is not configured");
    }
  }
  const runtimeIdentity = mastraModel?.identity ?? adapter?.identity;
  if (!runtimeIdentity) return errors.serviceUnavailable(c, "AI agent is not configured");

  const dbMessages = await loadRecentAgentMessageHistory(body.projectId);
  const chatHistory = dbMessages.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));
  const trustedUserText = [
    ...dbMessages
      .filter((message) => message.role === "user")
      .flatMap((message) =>
        message.content.flatMap((segment) => (segment.type === "text" ? [segment.content] : [])),
      ),
    body.message,
  ].join("\n");
  const preparedMemory = await prepareProjectMemory({
    projectId: body.projectId,
    userId: session.user.id,
    ...(adapter ? { adapter } : {}),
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
  const [recentSteps, generationTaskContext] = await Promise.all([
    loadRecentAgentStepSummaries(body.projectId, session.user.id),
    loadRecentGenerationTaskContext(body.projectId, session.user.id),
  ]);
  const taskSummaries = generationTaskContext.summaries;
  let referenceImages = body.referenceImages;
  const referenceCatalog = buildConversationReferenceCatalog({
    currentContent: body.persistedContent,
    chatHistory,
    generatedImages: generationTaskContext.recentGeneratedImages,
    projectId: body.projectId,
  });
  const skillSystemBlock = buildProductSkillSystemBlock(skillRoute);
  let boardLogoContext: string | undefined;
  const boardSelected = skillRoute.skill?.id === "logo-brand-board";
  if (boardSelected && skillSystemBlock) {
    try {
      const logos = await boardLogoInput({
        referenceCatalog,
        canvasContext: body.canvasContext,
        projectId: body.projectId,
        userId: session.user.id,
        brandContext: brandContext ?? undefined,
        userMessage: body.message,
      });
      boardLogoContext = logos.text;
      referenceImages = [...new Set([...logos.urls, ...(referenceImages ?? [])])];
    } catch {
      return errors.forbidden(c, "The selected logo is unavailable");
    }
  }
  const agentTools = await buildAgentTools({
    boardSelected,
    includeBrandBoard:
      boardSelected ||
      body.canvasContext.shapes.some(
        (shape) => shape.type === "frame" && shape.id.startsWith("shape:brand-board-"),
      ),
    includeV2CanvasTools: Boolean(mastraModel),
    includeWebResearch: includeAgentWebResearch(),
  });
  const sessionRequest = buildAgentSessionRequest({
    chatHistory,
    currentMessage: body.message,
    persistedContent: body.persistedContent,
    canvasContext: body.canvasContext,
    tools: agentTools,
    brandContext: brandContext ?? undefined,
    modelPreferences: body.generationOverrides,
    recentSteps,
    taskSummaries,
    moodboardContext: moodboardContext ?? undefined,
    referenceImages,
    referenceCatalog: availableImageReferences({
      referenceCatalog,
      canvasContext: body.canvasContext,
      projectId: body.projectId,
    }),
    projectMemory: preparedMemory.memory?.content,
    additionalSystemBlocks: skillSystemBlock ? [skillSystemBlock] : undefined,
    enableCanvasVision: Boolean(mastraModel),
    enableCanvasHarness: Boolean(mastraModel),
  });
  const modelRequest = sessionRequest.request;
  if (boardLogoContext) {
    modelRequest.initialMessages.push({ role: "user", content: boardLogoContext });
  }
  modelRequest.selectedSkill = skillRoute.skill;
  const requestSnapshot = {
    system: modelRequest.system.map((block) => ({
      text: block.text,
      ...(block.cacheHint ? { cacheHint: block.cacheHint } : {}),
    })),
    initialMessages: modelRequest.initialMessages,
    tools: modelRequest.tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    })),
    maxOutputTokens: modelRequest.maxOutputTokens,
    disableParallelToolCalls: modelRequest.disableParallelToolCalls,
    ...(modelRequest.requiredToolName ? { requiredToolName: modelRequest.requiredToolName } : {}),
  };
  const contextBudget: ContextBudgetTelemetry = {
    ...sessionRequest.contextBudget,
    preflightMs: performance.now() - requestReceivedAt,
    recentHistoryMessageCount: Math.max(0, modelRequest.initialMessages.length - 1),
    projectMemoryRevision: preparedMemory.telemetry.revision,
    projectMemoryChars: preparedMemory.telemetry.chars,
    projectMemoryCompactionAttempted: preparedMemory.telemetry.compactionAttempted,
    projectMemoryCompactionSucceeded: preparedMemory.telemetry.compactionSucceeded,
    projectMemoryCompactedMessageCount: preparedMemory.telemetry.compactedMessageCount,
  };
  const runId = randomUUID();
  let persistedRequestSnapshot: AgentRequestSnapshotRef | null = null;
  try {
    persistedRequestSnapshot = await storeAgentRequestSnapshot({
      projectId: body.projectId,
      runId,
      snapshot: requestSnapshot,
    });
  } catch (snapshotError) {
    // Diagnostic snapshots are best-effort: a storage outage must never block
    // the conversation itself. The run still persists without a snapshot.
    appLogger.warn(
      {
        runId,
        err: snapshotError instanceof Error ? snapshotError.message : String(snapshotError),
      },
      "failed to store agent request snapshot; continuing without it",
    );
  }
  const started = await startAgentRun({
    runId,
    projectId: body.projectId,
    userId: session.user.id,
    model: runtimeIdentity.model,
    requestId: c.var.requestId,
    selectedSkillId: skillRoute.skill?.id ?? null,
    skillSnapshot: skillRoute.skill,
    clientSubmissionId: body.clientSubmissionId,
    userMessage: {
      text: body.message,
      content: body.persistedContent,
    },
    ...(persistedRequestSnapshot ? { requestSnapshot: persistedRequestSnapshot } : {}),
  });

  if (started.duplicate) return ok(c, { runId: started.runId, duplicate: true });
  const { userMessageId } = started;
  c.header("X-Agent-Run-Id", runId);

  // A user can stop during preflight, before an SSE abort listener exists.
  if (requestSignal.aborted) {
    await finalizeAgentRun({
      runId,
      projectId: body.projectId,
      userId: session.user.id,
      status: "cancelled",
      assistantSegments: [],
    });
    return new Response(null, { status: 499 });
  }

  const context = {
    request: modelRequest,
    runId,
    userMessageId,
    projectId: body.projectId,
    userId: session.user.id,
    userMessage: body.message,
    generationOverrides: body.generationOverrides,
    referenceCatalog,
    brandContext: brandContext ?? undefined,
    brandKitSnapshot: brandApplication?.snapshot,
    moodboardContext: moodboardContext ?? undefined,
    canvasShapeIds: body.canvasContext.shapes.map((shape) => shape.id),
    canvasContext: body.canvasContext,
    taskSummaries,
    enableCanvasHarness: Boolean(mastraModel),
    contextBudget,
    waitForCanvasActionAcknowledgements: c.req.header("X-Agent-Canvas-Action-Ack") === "wait",
  };
  const clearanceSessionId = needsGenerationClearance(session, "app") ? session.session.id : null;
  const runtimeInput = {
    ...context,
    aiService: c.var.aiService,
    ensureGenerationClearance: questionClearance(
      session.user.id,
      clearanceSessionId,
      requestSignal,
    ),
    steering: createAgentSteeringController(context),
  };
  return streamSSE(c, (stream) => {
    if (mastraModel && runtimeSelection.engine === "mastra") {
      return runMastraAgentRuntime({
        ...runtimeInput,
        stream,
        model: mastraModel.model,
        identity: mastraModel.identity,
        trustedUserText,
        questions: createAgentQuestionLifecycle(
          {
            ...context,
            modelChoice: runtimeSelection.model,
            identity: mastraModel.identity,
            trustedUserText,
            clearanceSessionId,
          },
          (receipt) => stream.writeSSE({ event: "question", data: JSON.stringify(receipt) }),
        ),
      });
    }
    if (!adapter) throw new Error("Legacy Agent adapter was not initialized");
    return runAgentRuntime({
      ...runtimeInput,
      stream,
      adapter,
    });
  });
});

export default chatRoute;
