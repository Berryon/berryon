import { randomUUID } from "node:crypto";
import { zValidator } from "@hono/zod-validator";
import {
  type AgentMessageSegment,
  ERROR_CODES,
  flowAgentChatRequestSchema,
  flowRunCanContinue,
} from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { db } from "../../db";
import { agentEvents, agentMessages, agentRuns, flowRuns, projects } from "../../db/schema";
import { env } from "../../env";
import { AgentChatRateLimitError, agentChatRateLimit } from "../../lib/agent-chat-rate-limit";
import { resolveAgentImageDataUrl } from "../../lib/agent-image-resolver";
import { buildAgentModelSessionRequest } from "../../lib/agent-model/request";
import { selfHostModelFailure } from "../../lib/agent-model/self-host-model-failure";
import type { AgentTextMessage } from "../../lib/agent-model/types";
import { isAgentRunBalanceBlocked, settleAgentRunChargeSafely } from "../../lib/agent-run-billing";
import { getByokOverridesForUser } from "../../lib/byok-store";
import { resumeDesktopRun } from "../../lib/desktop-ai-routing";
import { flowServerRunsEnabled } from "../../lib/flow-runs";
import { appLogger } from "../../lib/logger";
import { getSessionOrMock } from "../../lib/mock-session";
import {
  PricingUnavailableError,
  refreshPricingTariffsIfStale,
} from "../../lib/pricing-tariffs-loader";
import { err, errors, ok } from "../../lib/response";
import { isSelfHostMode } from "../../lib/self-host-mode";
import { verifyProjectAccess } from "../ai-images/helpers";
import { finalizeAgentRun, startAgentRun } from "./agent-run-persistence";
import { FlowGraphSession } from "./flow-graph-session";
import { renderFlowMedia } from "./flow-media-render";
import { FlowMediaViews } from "./flow-media-views";
import { buildFlowSystemBlocks, buildFlowUserMessage } from "./flow-prompt";
import { loadRecentGenerationTaskSummaries } from "./generation-task-context";
import {
  createMastraModel,
  type MastraModelConfig,
  resolveAgentRuntimeSelection,
} from "./mastra-model";
import { runMastraAgentRuntime } from "./mastra-runtime";
import { loadRecentAgentMessageHistory } from "./message-history";
import { modelWithImageViews } from "./pin-model-views";
import { formatFlowRunReport, formatHistoryMessageContent } from "./prompt-messages";
import {
  conversationLanguage,
  languageHistory,
  withConversationLanguage,
} from "./response-language";
import { buildFlowAgentTools } from "./tools";

const FLOW_TASK_EVIDENCE_LIMIT = 50;
const flowChatLogger = appLogger.child({ component: "flow-agent-chat" });

export interface FlowChatRouteOptions {
  createModel?: typeof createMastraModel;
  renderMedia?: typeof renderFlowMedia;
}

export function createFlowChatRoute({
  createModel = createMastraModel,
  renderMedia = renderFlowMedia,
}: FlowChatRouteOptions = {}) {
  const route = new Hono();
  route.onError((error, c) => {
    if (error instanceof AgentChatRateLimitError) return error.response(c);
    throw error;
  });
  return route.post("/", zValidator("json", flowAgentChatRequestSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const userId = session.user.id;
    const {
      projectId,
      clientSubmissionId: submission,
      message,
      runReport: browserReport,
      continueRunId,
      graph,
      uiLocale,
    } = c.req.valid("json");

    return resumeDesktopRun(continueRunId, async () => {
      try {
        await refreshPricingTariffsIfStale();
      } catch (error) {
        if (error instanceof PricingUnavailableError)
          return err(c, 503, error.message, "PRICING_UNAVAILABLE");
        throw error;
      }

      const { error } = await verifyProjectAccess(c, projectId, userId);
      if (error) return error;
      const project = await db.query.projects.findFirst({
        columns: { editorType: true },
        where: eq(projects.id, projectId),
      });
      if (project?.editorType !== "flow")
        return errors.badRequest(c, "The Flow Agent works in node canvas projects only");

      const clientSubmissionId = continueRunId ?? submission;
      const savedByServer = browserReport?.nodes.some(({ operation }) => !operation);
      if (savedByServer && flowServerRunsEnabled(userId))
        return errors.badRequest(c, "Continue from the saved report");
      let runReport = browserReport;
      if (continueRunId) {
        const [row] = await db
          .select({
            status: flowRuns.status,
            agent: flowRuns.agent,
            content: agentMessages.content,
          })
          .from(flowRuns)
          .innerJoin(agentMessages, eq(agentMessages.id, flowRuns.id))
          .where(
            and(
              eq(flowRuns.id, continueRunId),
              eq(flowRuns.userId, userId),
              eq(flowRuns.projectId, projectId),
              eq(agentMessages.projectId, projectId),
              eq(agentMessages.userId, userId),
            ),
          );
        const report = row?.content[0];
        if (
          !row?.agent ||
          report?.type !== "flow_run" ||
          !flowRunCanContinue(row.status, report.followUp)
        )
          return errors.badRequest(c, "No pending next step");
        runReport = report;
      }

      const [existing] = await db
        .select({ runId: agentRuns.id, status: agentRuns.status })
        .from(agentRuns)
        .where(
          and(
            eq(agentRuns.userId, userId),
            eq(agentRuns.projectId, projectId),
            eq(agentRuns.clientSubmissionId, clientSubmissionId),
          ),
        );
      if (existing)
        return ok(c, { runId: existing.runId, duplicate: true, status: existing.status });

      if (await isAgentRunBalanceBlocked(userId))
        return err(c, 402, "Insufficient balance", ERROR_CODES.INSUFFICIENT_BALANCE);
      const limited = await agentChatRateLimit(userId);
      if (limited) return limited.response(c);

      const byok = await getByokOverridesForUser(userId);
      const selection = resolveAgentRuntimeSelection({ agentEngine: "mastra" });
      let model: MastraModelConfig;
      try {
        if (selection.engine !== "mastra")
          throw new Error("The Flow Agent needs the Mastra runtime");
        model = createModel(selection.model, env, {
          byok,
          requestId: c.var.requestId,
          resolveImageDataUrl: (url, signal) =>
            resolveAgentImageDataUrl(userId, url, signal, c.var.requestId),
        });
      } catch (modelError) {
        flowChatLogger.warn({ err: modelError }, "Flow Agent model is not configured");
        if (isSelfHostMode()) return selfHostModelFailure(c, modelError);
        return errors.serviceUnavailable(
          c,
          "Agent LLM is not configured: set OPENAI_API_KEY, DEEPSEEK_API_KEY, or ANTHROPIC_API_KEY",
        );
      }

      const [stored, tools, taskSummaries] = await Promise.all([
        loadRecentAgentMessageHistory(projectId, userId),
        buildFlowAgentTools(),
        loadRecentGenerationTaskSummaries(projectId, userId, FLOW_TASK_EVIDENCE_LIMIT),
      ]);
      const flowGraph = new FlowGraphSession(
        graph,
        runReport,
        flowServerRunsEnabled(userId)
          ? async (payload) => {
              await db.insert(agentEvents).values({
                runId: payload.runId,
                projectId,
                userId,
                type: "flow_proposal",
                payload,
              });
            }
          : undefined,
      );
      const history = stored.messages.flatMap((entry): AgentTextMessage[] => {
        if (entry.id === continueRunId) return [];
        const role = entry.role === "assistant" ? "assistant" : "user";
        const content = flowGraph.describeMentions(
          formatHistoryMessageContent(role, entry.content),
        );
        return content.trim() ? [{ role, content }] : [];
      });
      const flowMedia = new FlowMediaViews((node, signal) => renderMedia(userId, node, signal));
      const content: AgentMessageSegment[] = [
        runReport ?? { type: "text", content: message ?? "" },
      ];
      const userText = runReport
        ? formatFlowRunReport(runReport, (nodeId) => flowGraph.describeIds([nodeId]))
        : flowGraph.describeMentions(message ?? "");
      const spoken = languageHistory(stored.messages, userId);
      if (stored.earlierLanguage)
        spoken.unshift([
          { type: "text", content: "", conversationLanguage: stored.earlierLanguage },
        ]);
      const language = conversationLanguage(content, spoken, uiLocale);
      const request = buildAgentModelSessionRequest({
        system: buildFlowSystemBlocks(),
        initialMessages: [
          ...history,
          {
            role: "user",
            content: buildFlowUserMessage({ message: userText, graph: flowGraph, language }),
          },
        ],
        tools,
      });
      request.responseLanguage = language;

      const runId = randomUUID();
      const started = await startAgentRun({
        runId,
        projectId,
        userId,
        model: model.identity.model,
        requestId: c.var.requestId,
        selectedSkillId: null,
        clientSubmissionId,
        existingUserMessageId: continueRunId,
        onCreated: continueRunId
          ? async (tx) => {
              const [claimed] = await tx
                .update(flowRuns)
                .set({ continued: true })
                .where(and(eq(flowRuns.id, continueRunId), eq(flowRuns.continued, false)))
                .returning({ id: flowRuns.id });
              if (!claimed) throw new Error("Report already delivered");
            }
          : undefined,
        userMessage: { text: userText, content: withConversationLanguage(content, language) },
      });
      if (started.duplicate)
        return ok(c, { runId: started.runId, duplicate: true, status: started.status });
      c.header("X-Agent-Run-Id", runId);

      if (c.req.raw.signal.aborted) {
        await finalizeAgentRun({
          runId,
          projectId,
          userId,
          status: "cancelled",
          assistantSegments: [],
        });
        await settleAgentRunChargeSafely(runId);
        return new Response(null, { status: 499 });
      }

      return streamSSE(c, (stream) =>
        runMastraAgentRuntime({
          stream,
          model: modelWithImageViews(model.model, flowMedia.images),
          identity: model.identity,
          request,
          runId,
          userMessageId: started.userMessageId,
          projectId,
          userId,
          userMessage: userText,
          taskSummaries,
          aiService: c.var.aiService,
          flowGraph,
          flowMedia,
          waitForCanvasActionAcknowledgements: true,
        }).finally(() => settleAgentRunChargeSafely(runId)),
      );
    });
  });
}

export default createFlowChatRoute();
