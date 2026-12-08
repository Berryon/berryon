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
  deliverableBindingsSchema,
  ERROR_CODES,
  MAX_AGENT_COMPOSER_REFERENCES,
  mediaReferenceSchema,
} from "@repo/shared";
import { and, desc, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { db } from "../../db";
import { agentRunInputs, agentRuns, agentSteps } from "../../db/schema";
import { env } from "../../env";
import { AgentChatRateLimitError, agentChatRateLimit } from "../../lib/agent-chat-rate-limit";
import { resolveAgentImageDataUrl } from "../../lib/agent-image-resolver";
import { designEvalModelFetch } from "../../lib/agent-model/design-eval-limits";
import { createAgentModelAdapter } from "../../lib/agent-model/factory";
import type { AgentModelAdapter } from "../../lib/agent-model/types";
import { AgentRunUsageMeter } from "../../lib/agent-model/usage-meter";
import { isAgentRunBalanceBlocked, settleAgentRunChargeSafely } from "../../lib/agent-run-billing";
import { buildBrandContextForAgent, readBrandBrief } from "../../lib/brand-brief-store";
import { getByokOverridesForUser } from "../../lib/byok-store";
import { agentClearanceSessionId } from "../../lib/generation-clearance-policy";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { appLogger } from "../../lib/logger";
import { assertMediaResourceAccess, collectMediaReferences } from "../../lib/media-resource-access";
import { getSessionOrMock } from "../../lib/mock-session";
import { loadMoodboardContext } from "../../lib/moodboard-context";
import { err, errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import { storeAgentRequestSnapshot } from "./agent-log-store";
import { writeSessionLog } from "./agent-logger";
import { createAgentQuestionLifecycle, questionClearance } from "./agent-question-context";
import { finalizeAgentRun, startAgentRun } from "./agent-run-persistence";
import { runAgentRuntime } from "./agent-runtime";
import { createAgentSteeringController } from "./agent-steering-controller";
import type { ContextBudgetTelemetry } from "./context-budget";
import {
  loadConversationImageRevisions,
  withConversationRevisions,
} from "./conversation-image-revisions";
import { loadProjectDeliverables } from "./deliverables/ledger";
import { isDeliverablesEnabled } from "./deliverables/plan";
import { describeProgress } from "./deliverables/progress";
import { recoverChat, submitQuotedChat } from "./deliverables/routes";
import { resolveGenerationPlaceholders } from "./generation-placeholders";
import { loadRecentGenerationTaskContext } from "./generation-task-context";
import { projectImageUploads } from "./image-edit-uploads";
import { ImagePinError, prepareMessagePins } from "./image-pins";
import {
  createMastraModel,
  type MastraModelConfig,
  resolveAgentRuntimeSelection,
} from "./mastra-model";
import { runMastraAgentRuntime } from "./mastra-runtime";
import { loadRecentAgentMessageHistory } from "./message-history";
import { buildAgentSessionRequest } from "./model-request";
import { preparePinModelViews } from "./pin-model-views";
import { redactInlineImageBlocks } from "./pin-prompt";
import { prepareProjectMemory } from "./project-memory";
import type { AgentRecentStepSummary } from "./prompt";
import { availableImageReferences, buildConversationReferenceCatalog } from "./prompt-messages";
import { resolveAgentResponseLanguage } from "./response-language";
import { loadAgentSkillVersion } from "./skill-history";
import { getProductSkillMetadata, snapshotForStorage } from "./skill-registry";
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
    quoteToken: z.string().min(1).max(256).optional(),
    direction: z.string().trim().max(4000).optional(),
    roleBindings: deliverableBindingsSchema.optional(),
    selectedSkillVersion: z.string().min(1).max(128).optional(),
    generationOverrides: agentGenerationOverridesSchema.optional(),
    referenceImages: z.array(mediaReferenceSchema).max(MAX_AGENT_COMPOSER_REFERENCES).optional(),
    moodboardId: z.guid().optional(),
    agentEngine: z.enum(["legacy", "mastra"]).optional(),
    uiLocale: z.string().trim().min(2).max(35).optional(),
  })
  .refine((value) => Boolean(value.message?.trim() || value.content), {
    message: "Message or ordered content is required",
  });

type ParsedChatRequest = z.infer<typeof chatRequestSchema>;
export type ChatRequest = Omit<ParsedChatRequest, "message"> & {
  message: string;
  persistedContent: AgentMessageSegment[];
  pins?: ReturnType<typeof normalizeUserMessage>["pins"];
};

/** The words a user typed in one message: text segments and pin notes, without @labels. */
function userTextOf(content: AgentMessageSegment[]): string {
  return content
    .flatMap((segment) => {
      if (segment.type === "text") return [segment.content];
      if (segment.type === "pins")
        return segment.items.flatMap((pin) => (pin.note ? [pin.note] : []));
      return [];
    })
    .join("\n");
}

const chatRoute = new Hono();
chatRoute.onError((error, c) => {
  if (error instanceof GenerationTaskSubmissionError)
    return err(c, error.status, error.message, error.code, undefined, error.details);
  if (error instanceof AgentChatRateLimitError) return error.response(c);
  throw error;
});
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
      // Extract only toolUseBlocks in Postgres instead of shipping entire TOASTed responseContent.
      toolUseBlocks: sql<unknown>`${agentSteps.responseContent}->'toolUseBlocks'`,
    })
    .from(agentSteps)
    .innerJoin(agentRuns, eq(agentSteps.runId, agentRuns.id))
    .where(and(eq(agentRuns.projectId, projectId), eq(agentRuns.userId, userId)))
    .orderBy(desc(agentSteps.createdAt))
    .limit(8);

  return rows.reverse().map((row) => ({
    turnIndex: row.turnIndex,
    stopReason: row.stopReason,
    toolNames: extractStepToolNames({ toolUseBlocks: row.toolUseBlocks }),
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
      pins: normalized.pins,
    };
  } catch {
    return errors.badRequest(c, "Invalid JSON body");
  }

  const { error } = await verifyProjectAccess(c, body.projectId, session.user.id);
  if (error) return error;

  // Reconcile an accepted request before model setup, compaction, or diagnostic uploads.
  if (body.clientSubmissionId) {
    const [[existing], [acceptedSteer]] = await Promise.all([
      db
        .select({ runId: agentRuns.id })
        .from(agentRuns)
        .where(
          and(
            eq(agentRuns.userId, session.user.id),
            eq(agentRuns.projectId, body.projectId),
            eq(agentRuns.clientSubmissionId, body.clientSubmissionId),
          ),
        ),
      db
        .select({ runId: agentRunInputs.runId })
        .from(agentRunInputs)
        .where(
          and(
            eq(agentRunInputs.userId, session.user.id),
            eq(agentRunInputs.projectId, body.projectId),
            eq(agentRunInputs.clientSubmissionId, body.clientSubmissionId),
          ),
        ),
    ]);
    if (existing && body.quoteToken) return recoverChat(c, body, session.user.id, existing.runId);
    if (existing) return ok(c, { runId: existing.runId, duplicate: true });
    if (acceptedSteer) return ok(c, { runId: acceptedSteer.runId, duplicate: true });
  }

  if (await isAgentRunBalanceBlocked(session.user.id)) {
    return err(c, 402, "Insufficient balance", ERROR_CODES.INSUFFICIENT_BALANCE);
  }

  const limit = await agentChatRateLimit(session.user.id);
  if (limit) return limit.response(c);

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

  // Current pins are verified and bound to their resource version before anything is persisted.
  let pinPreparation: Awaited<ReturnType<typeof prepareMessagePins>> | undefined;
  if (body.pins?.length) {
    try {
      pinPreparation = await prepareMessagePins({
        userId: session.user.id,
        currentPins: body.pins,
        persistedContent: body.persistedContent,
        chatHistory: [],
        canvasContext: body.canvasContext,
      });
    } catch (pinError) {
      if (!(pinError instanceof ImagePinError)) throw pinError;
      if (pinError.status === 403) return errors.forbidden(c, pinError.message);
      if (pinError.status === 409) return errors.conflict(c, pinError.message);
      return errors.badRequest(c, pinError.message);
    }
    body.persistedContent = pinPreparation.persistedContent;
  }

  const moodboardContext = body.moodboardId
    ? await loadMoodboardContext(session.user.id, body.moodboardId)
    : null;
  if (body.moodboardId && !moodboardContext) {
    return errors.notFound(c, "Moodboard not found");
  }

  if (body.quoteToken) return submitQuotedChat(c, body, session.user.id, session.session.id);
  if (body.roleBindings && !body.selectedSkillId)
    return errors.badRequest(c, "Choose a skill for the bound inputs");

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

  const dbMessages = await loadRecentAgentMessageHistory(body.projectId);
  const chatHistory = dbMessages.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));
  const priorUserTexts = dbMessages
    .filter((message) => message.role === "user")
    .map((message) => userTextOf(message.content))
    .filter(Boolean);
  const responseLanguage = resolveAgentResponseLanguage({
    currentText: userTextOf(body.persistedContent),
    priorUserTexts,
    uiLocale: body.uiLocale,
  });

  const skillRoute = routeProductSkill({
    message: body.content
      ? body.content.flatMap((part) => (part.type === "text" ? [part.content] : [])).join("")
      : body.message,
    photos: body.referenceImages,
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
      skillSnapshot: skillRoute.skill && snapshotForStorage(skillRoute.skill),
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
    return completeWithText(
      "skill-router",
      buildProductSkillChoiceMessage(skillRoute, responseLanguage),
    );
  }

  let adapter: AgentModelAdapter | null = null;
  let mastraModel: MastraModelConfig | null = null;
  const runtimeSelection = resolveAgentRuntimeSelection(body);
  const byok = await getByokOverridesForUser(session.user.id).catch(() => undefined);
  const byokDeepseekKey = byok?.deepseekApiKey?.trim();
  const byokAnthropicKey = byok?.anthropicApiKey?.trim();
  const byokOpenaiKey = byok?.openaiApiKey?.trim();
  const effectiveModelEnv = {
    ...env,
    ...(byokDeepseekKey
      ? {
          DEEPSEEK_API_KEY: byokDeepseekKey,
          DEEPSEEK_BASE_URL: byok?.deepseekBaseUrl?.trim() || "https://api.deepseek.com",
          DEEPSEEK_MODEL: byok?.deepseekModel?.trim() || "deepseek-chat",
        }
      : {}),
    ...(byokAnthropicKey
      ? {
          ANTHROPIC_API_KEY: byokAnthropicKey,
          ANTHROPIC_BASE_URL: byok?.anthropicBaseUrl?.trim() || "https://api.anthropic.com",
          ANTHROPIC_MODEL: byok?.anthropicModel?.trim() || "claude-sonnet-4-6",
        }
      : {}),
    ...(byokOpenaiKey
      ? {
          OPENAI_API_KEY: byokOpenaiKey,
          OPENAI_BASE_URL: byok?.openaiBaseUrl?.trim() || "https://api.openai.com/v1",
          OPENAI_MODEL: byok?.openaiModel?.trim() || "gpt-4o",
        }
      : {}),
  };
  if (runtimeSelection.engine === "mastra") {
    try {
      mastraModel = createMastraModel(runtimeSelection.model, effectiveModelEnv, {
        requestId: c.var.requestId,
        fetchModel: designEvalModelFetch(session.user.id),
        resolveImageDataUrl: (url, signal) =>
          resolveAgentImageDataUrl(session.user.id, url, signal, c.var.requestId),
      });
    } catch (error) {
      chatLogger.warn({ err: error }, "Agent V2 model is not configured");
      return errors.serviceUnavailable(
        c,
        "Agent LLM is not configured: set OPENAI_API_KEY, DEEPSEEK_API_KEY, or ANTHROPIC_API_KEY",
      );
    }
  } else {
    try {
      adapter = createAgentModelAdapter(effectiveModelEnv);
    } catch (error) {
      chatLogger.warn({ err: error }, "agent model is not configured");
      return errors.serviceUnavailable(c, "AI agent is not configured");
    }
  }
  const runtimeIdentity = mastraModel?.identity ?? adapter?.identity;
  if (!runtimeIdentity) return errors.serviceUnavailable(c, "AI agent is not configured");
  // Usage before the run row exists is held, then written once the run starts.
  const usageMeter = new AgentRunUsageMeter();

  const [
    preparedMemory,
    brandResult,
    recentSteps,
    generationTaskContext,
    revisions,
    uploads,
    resolvedCanvas,
    packs,
    agentTools,
    resolvedPinPreparation,
  ] = await Promise.all([
    prepareProjectMemory({
      projectId: body.projectId,
      userId: session.user.id,
      // Mastra compacts after the turn (see compactMastraMemoryAfterTurn) so the user never
      // waits on it; this read only loads the current memory.
      ...(adapter && !mastraModel
        ? { adapter: usageMeter.adapter(adapter, "project_memory") }
        : {}),
    }).catch((error) => {
      chatLogger.warn(
        { err: error, projectId: body.projectId },
        "failed to prepare project memory",
      );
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
    }),
    loadServerBrandApplication(body.projectId)
      .then((value) => ({ ok: true as const, value }))
      .catch((error) => ({ ok: false as const, error })),
    loadRecentAgentStepSummaries(body.projectId, session.user.id),
    loadRecentGenerationTaskContext(body.projectId, session.user.id),
    loadConversationImageRevisions(body.projectId, session.user.id, body.canvasContext),
    projectImageUploads(session.user.id, body.projectId),
    resolveGenerationPlaceholders(body.canvasContext, body.projectId, session.user.id),
    isDeliverablesEnabled()
      ? loadProjectDeliverables({ projectId: body.projectId }, session.user.id)
      : Promise.resolve([]),
    buildAgentTools({
      includeV2CanvasTools: Boolean(mastraModel),
      allowPaidTools: true,
      includeWebResearch: includeAgentWebResearch(),
    }),
    pinPreparation
      ? Promise.resolve(pinPreparation)
      : prepareMessagePins({
          userId: session.user.id,
          persistedContent: body.persistedContent,
          chatHistory,
          canvasContext: body.canvasContext,
        }),
  ]);
  if (!brandResult.ok) {
    chatLogger.error(
      { err: brandResult.error, projectId: body.projectId },
      "failed to load Brand Kit",
    );
    return errors.internal(c, "Failed to load Brand Kit");
  }
  const brandApplication = brandResult.value;
  pinPreparation = resolvedPinPreparation;
  const brandContext = brandApplication?.context ?? null;

  const trustedUserText = [
    ...dbMessages
      .filter((message) => message.role === "user")
      .flatMap((message) =>
        message.content.flatMap((segment) => (segment.type === "text" ? [segment.content] : [])),
      ),
    body.message,
  ].join("\n");
  const taskSummaries = generationTaskContext.summaries;
  const referenceImages = body.referenceImages;
  const catalog = buildConversationReferenceCatalog({
    currentContent: body.persistedContent,
    chatHistory,
    generatedImages: generationTaskContext.recentGeneratedImages,
    projectId: body.projectId,
  });
  const referenceCatalog = withConversationRevisions(
    [
      ...catalog,
      ...uploads.map((upload) => ({
        id: `project-upload:${upload.id}`,
        url: upload.url,
        source: "project_upload" as const,
        currentTurn: false,
        label: upload.label || "Uploaded image",
        uploadedAt: upload.createdAt.toISOString(),
      })),
    ],
    revisions,
  );
  const isDeliverableSkill = Boolean(skillRoute.skill && skillRoute.skill.category !== "style");
  const skillSystemBlock = buildProductSkillSystemBlock(skillRoute);
  const sessionRequest = buildAgentSessionRequest({
    chatHistory,
    currentMessage: body.message,
    persistedContent: body.persistedContent,
    canvasContext: resolvedCanvas,
    tools: agentTools,
    brandContext: brandContext ?? undefined,
    modelPreferences: body.generationOverrides,
    recentSteps,
    taskSummaries,
    moodboardContext: moodboardContext ?? undefined,
    referenceImages,
    referenceCatalog: availableImageReferences({
      referenceCatalog,
      canvasContext: resolvedCanvas,
      projectId: body.projectId,
    }),
    projectMemory: preparedMemory.memory?.content,
    deliverableLedger: packs.length || isDeliverableSkill ? packs.map(describeProgress) : undefined,
    additionalSystemBlocks: skillSystemBlock ? [skillSystemBlock] : undefined,
    enableCanvasVision: Boolean(mastraModel),
    enableCanvasHarness: Boolean(mastraModel),
    pinContext: pinPreparation.prompt,
    responseLanguage,
  });
  const runId = randomUUID();
  let modelRequest = sessionRequest.request;
  if (mastraModel && pinPreparation.prompt) {
    const prepared = preparePinModelViews(
      mastraModel.model,
      modelRequest,
      runId,
      pinPreparation.prompt.images,
    );
    mastraModel = { ...mastraModel, model: prepared.model };
    modelRequest = prepared.request;
  }
  modelRequest.selectedSkill = skillRoute.skill;
  const requestSnapshot = {
    system: modelRequest.system.map((block) => ({
      text: block.text,
      ...(block.cacheHint ? { cacheHint: block.cacheHint } : {}),
    })),
    initialMessages: redactInlineImageBlocks(modelRequest.initialMessages),
    tools: modelRequest.tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    })),
    maxOutputTokens: modelRequest.maxOutputTokens,
    disableParallelToolCalls: modelRequest.disableParallelToolCalls,
    ...(modelRequest.requiredToolName ? { requiredToolName: modelRequest.requiredToolName } : {}),
    responseLanguage,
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
  const [persistedRequestSnapshot, started] = await Promise.all([
    storeAgentRequestSnapshot({
      projectId: body.projectId,
      runId,
      snapshot: requestSnapshot,
    }).catch((snapshotError) => {
      // Diagnostic snapshots are best-effort: a storage outage must never block
      // the conversation itself. The run still persists without a snapshot.
      appLogger.warn(
        {
          runId,
          err: snapshotError instanceof Error ? snapshotError.message : String(snapshotError),
        },
        "failed to store agent request snapshot; continuing without it",
      );
      return null;
    }),
    startAgentRun({
      runId,
      projectId: body.projectId,
      userId: session.user.id,
      model: runtimeIdentity.model,
      requestId: c.var.requestId,
      selectedSkillId: skillRoute.skill?.id ?? null,
      skillSnapshot: skillRoute.skill && snapshotForStorage(skillRoute.skill),
      clientSubmissionId: body.clientSubmissionId,
      userMessage: {
        text: body.message,
        content: body.persistedContent,
      },
    }),
  ]);
  if (!started.duplicate && persistedRequestSnapshot) {
    void db
      .update(agentRuns)
      .set({ requestSnapshot: persistedRequestSnapshot })
      .where(eq(agentRuns.id, runId))
      .catch(() => undefined);
  }

  if (started.duplicate) return ok(c, { runId: started.runId, duplicate: true });
  const { userMessageId } = started;
  c.header("X-Agent-Run-Id", runId);
  await usageMeter.bindRun(runId);

  // A user can stop during preflight, before an SSE abort listener exists.
  if (requestSignal.aborted) {
    await finalizeAgentRun({
      runId,
      projectId: body.projectId,
      userId: session.user.id,
      status: "cancelled",
      assistantSegments: [],
    });
    await settleAgentRunChargeSafely(runId);
    return new Response(null, { status: 499 });
  }

  const context = {
    request: modelRequest,
    runId,
    userMessageId,
    projectId: body.projectId,
    userId: session.user.id,
    userMessage: body.message,
    copySources: [
      userTextOf(body.persistedContent),
      ...priorUserTexts.slice().reverse(),
      ...(preparedMemory.memory?.content.decisions ?? []),
      ...(preparedMemory.memory?.content.constraints ?? []),
    ],
    generationOverrides: body.generationOverrides,
    referenceCatalog,
    imagePins: pinPreparation.runtime,
    brandContext: brandContext ?? undefined,
    brandKitSnapshot: brandApplication?.snapshot,
    moodboardContext: moodboardContext ?? undefined,
    canvasShapeIds: resolvedCanvas.shapes.map((shape) => shape.id),
    canvasContext: resolvedCanvas,
    taskSummaries,
    enableCanvasHarness: Boolean(mastraModel),
    contextBudget,
    waitForCanvasActionAcknowledgements: c.req.header("X-Agent-Canvas-Action-Ack") === "wait",
  };
  const clearanceSessionId = agentClearanceSessionId(session.session.id);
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
      // The run is billed once its background memory compaction has been metered too.
      const compactMastraMemoryAfterTurn = () => {
        void prepareProjectMemory({
          projectId: body.projectId,
          userId: session.user.id,
          mastraModel: usageMeter.model(mastraModel, "project_memory"),
        })
          .catch((error) =>
            chatLogger.warn(
              { err: error, projectId: body.projectId },
              "background project memory compaction failed",
            ),
          )
          .finally(() => settleAgentRunChargeSafely(runId));
      };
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
      }).finally(compactMastraMemoryAfterTurn);
    }
    if (!adapter) throw new Error("Legacy Agent adapter was not initialized");
    return runAgentRuntime({
      ...runtimeInput,
      stream,
      adapter,
    }).finally(() => settleAgentRunChargeSafely(runId));
  });
});

export default chatRoute;
