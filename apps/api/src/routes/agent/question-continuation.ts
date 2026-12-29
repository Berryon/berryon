import { isDeepStrictEqual } from "node:util";
import {
  type AgentMessageSegment,
  type AgentQuestionReceipt,
  taggedDecomposePayloadSchema,
} from "@repo/shared";
import { and, eq, max, sql } from "drizzle-orm";
import { db } from "../../db";
import { agentSteps, generationTasks } from "../../db/schema";
import { env } from "../../env";
import { resolveAgentImageDataUrl } from "../../lib/agent-image-resolver";
import { designEvalModelFetch } from "../../lib/agent-model/design-eval-limits";
import { settleAgentRunChargeSafely } from "../../lib/agent-run-billing";
import { getByokOverridesForUser } from "../../lib/byok-store";
import { resumeDesktopRun } from "../../lib/desktop-ai-routing";
import { appLogger } from "../../lib/logger";
import { getDefaultAIService } from "../../middleware/services";
import { createAgentQuestionLifecycle, questionClearance } from "./agent-question-context";
import {
  AgentQuestionConflict,
  AgentQuestionNotFound,
  type AgentQuestionScope,
  expireStalePendingQuestion,
  listOrphanQuestionContexts,
  listQuestionContinuations,
  listStalePendingQuestions,
  PENDING_QUESTION_TTL_MS,
  reopenChangedImageQuestion,
  type StoredAgentQuestion,
  suspendAgentQuestion,
  withQuestionContinuation,
} from "./agent-question-persistence";
import { failAgentRun } from "./agent-run-persistence";
import { createAgentSteeringController } from "./agent-steering-controller";
import { currentImageQuestionCandidates, revalidateImageQuestionAnswer } from "./image-edit-target";
import { ImagePinError } from "./image-pins";
import { createMastraModel, normalizeAgentV2Model } from "./mastra-model";
import { readMastraQuestionCheckpoint } from "./mastra-question";
import { getMastraQuestionStorage } from "./mastra-question-storage";
import { runMastraAgentRuntime } from "./mastra-runtime";
import { resumeFailureMessage } from "./mastra-runtime-error";
import type { RunMastraAgentRuntimeParams } from "./mastra-runtime-types";
import { restorePinModelViews } from "./pin-model-views";
import { loadQuestionCanvasContext } from "./question-canvas-context";
import { questionResponseStream } from "./question-client-delivery";
import { chineseCopyFor } from "./response-language";

type RuntimeStream = RunMastraAgentRuntimeParams["stream"];
const detachedStream: RuntimeStream = {
  aborted: false,
  onAbort: () => {},
  writeSSE: async () => {},
};

export function questionReceipt(stored: StoredAgentQuestion): AgentQuestionReceipt {
  return { question: stored.question, assistantMessageId: stored.assistantMessageId };
}

function copyLanguage(context: StoredAgentQuestion["context"]) {
  return context.request.responseLanguage ?? context.userMessage;
}

async function stopContinuation(
  stored: StoredAgentQuestion,
  stream: RuntimeStream,
  code: string,
  text: string,
  segments = stored.assistantSegments,
) {
  const result = await failAgentRun({
    ...stored.context,
    code,
    message: text,
    retryable: false,
    assistantSegments: [...segments, { type: "error", code, message: text, retryable: false }],
  });
  if (result.status === "failed") {
    await stream.writeSSE({
      event: "error",
      data: JSON.stringify({ code, message: text, retryable: false }),
    });
  }
}

async function reconcileInterruptedAnswer(stored: StoredAgentQuestion, stream: RuntimeStream) {
  // A new model request could choose fresh tool IDs. Reattach known tasks without replaying it.
  const tasks = await db
    .select({
      taskId: generationTasks.id,
      type: generationTasks.type,
      status: generationTasks.status,
      results: generationTasks.results,
      requestPayload: generationTasks.requestPayload,
    })
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.projectId, stored.projectId),
        eq(generationTasks.userId, stored.userId),
        eq(generationTasks.source, "agent"),
        sql`${generationTasks.requestPayload}->'metadata'->'agent'->>'runId' = ${stored.question.runId}`,
      ),
    );
  const segments = [...stored.assistantSegments];
  for (const task of tasks) {
    if (segments.some((s) => s.type === "generation_task" && s.taskId === task.taskId)) continue;
    const split = taggedDecomposePayloadSchema.safeParse(task.requestPayload);
    segments.push({
      type: "generation_task",
      taskId: task.taskId,
      mediaType: task.type === "image_generate" ? "image" : "video",
      status: task.status,
      results: task.results ?? undefined,
      ...(split.success && {
        operation: split.data.operation,
        sourceShapeId: split.data.metadata?.agent?.sourceShapeId,
      }),
    });
  }
  const zh = chineseCopyFor(copyLanguage(stored.context));
  let message = zh
    ? "恢复时无法确认上一步的结果。已停止重复执行，请查看画布后再决定下一步。"
    : "The previous action could not be confirmed after the interruption. Check your canvas before continuing.";
  if (tasks.length)
    message = zh
      ? "生成任务记录已找回。对话在继续时中断，请在这里查看任务进度。"
      : "Your generation tasks were recovered. The conversation was interrupted. You can follow the tasks here.";
  await stopContinuation(stored, stream, "AGENT_QUESTION_RESUME_INTERRUPTED", message, segments);
}

export async function continueAgentQuestion(
  scope: AgentQuestionScope,
  stream: RuntimeStream,
  aiService: RunMastraAgentRuntimeParams["aiService"],
  clearanceSessionId?: string | null,
) {
  return resumeDesktopRun(scope.runId, () =>
    resumeQuestion(scope, stream, aiService, clearanceSessionId),
  );
}
async function resumeQuestion(
  scope: AgentQuestionScope,
  stream: RuntimeStream,
  aiService: RunMastraAgentRuntimeParams["aiService"],
  clearanceSessionId?: string | null,
) {
  return withQuestionContinuation(scope, async (stored, beginResume) => {
    const { question } = stored;
    const context =
      clearanceSessionId === undefined ? stored.context : { ...stored.context, clearanceSessionId };
    const sendQuestion = (receipt: AgentQuestionReceipt) =>
      stream.writeSSE({ event: "question", data: JSON.stringify(receipt) });
    await sendQuestion(questionReceipt(stored));
    const lifecycle = createAgentQuestionLifecycle(context, sendQuestion);
    const checkpoint = await readMastraQuestionCheckpoint(lifecycle.storage, scope.runId);
    if (
      stored.attempts > 0 ||
      checkpoint?.toolCallId !== question.toolCallId ||
      question.answer === undefined
    ) {
      await reconcileInterruptedAnswer(stored, stream);
      return;
    }
    const current =
      context.canvasContext &&
      (await loadQuestionCanvasContext(scope.projectId, scope.userId, context.canvasContext));
    if (!current) {
      await stopContinuation(
        stored,
        stream,
        "AGENT_PROJECT_UNAVAILABLE",
        resumeFailureMessage("project_unavailable", copyLanguage(context)),
      );
      return;
    }
    const runtime = {
      ...context,
      canvasContext: current.canvasContext,
      canvasRevision: current.revision,
      canvasShapeIds: current.canvasContext.shapes.map((s) => s.id),
    };
    if (question.question.kind === "image") {
      const target = question.question.candidates.find((item) => item.id === question.answer);
      if (
        !target ||
        !(await revalidateImageQuestionAnswer(target, runtime, question.question.prompt))
      ) {
        const candidates = await currentImageQuestionCandidates(runtime, question.question.prompt);
        try {
          await sendQuestion(
            await reopenChangedImageQuestion(
              scope,
              { ...question.question, candidates },
              runtime,
              current.revision,
            ),
          );
        } catch (error) {
          // The canvas changed during validation. The durable, unstarted receipt remains claimable.
          if (!(error instanceof AgentQuestionConflict)) throw error;
        }
        return;
      }
    }
    // Rows saved before a model choice was retired keep its id and identity; they resume on the
    // current default instead of the stored model.
    const storedIdentity = context.identity;
    const model = createMastraModel(
      normalizeAgentV2Model(context.modelChoice),
      {
        ...env,
        ...(storedIdentity.provider === "deepseek" ? { DEEPSEEK_MODEL: storedIdentity.model } : {}),
        ...(storedIdentity.protocol === "anthropic-messages"
          ? { ANTHROPIC_MODEL: storedIdentity.model }
          : {}),
        AGENT_V2_DEEPSEEK_PROTOCOL:
          storedIdentity.protocol === "openai-responses"
            ? "openai-responses"
            : "openai-chat-completions",
      },
      {
        byok: await getByokOverridesForUser(scope.userId),
        fetchModel: designEvalModelFetch(scope.userId),
        resolveImageDataUrl: (url, signal) => resolveAgentImageDataUrl(scope.userId, url, signal),
      },
    );
    let resumedModel: typeof model.model;
    try {
      resumedModel = await restorePinModelViews(model.model, runtime);
    } catch (error) {
      if (!(error instanceof ImagePinError)) throw error;
      await stopContinuation(
        stored,
        stream,
        error.code,
        resumeFailureMessage("pins_unavailable", copyLanguage(context)),
      );
      return;
    }
    const [previous] = await db
      .select({ last: max(agentSteps.turnIndex) })
      .from(agentSteps)
      .where(eq(agentSteps.runId, scope.runId));
    const resumeRuntime = { ...runtime, identity: model.identity };
    await runMastraAgentRuntime({
      ...resumeRuntime,
      model: resumedModel,
      stream,
      aiService,
      steering: createAgentSteeringController(scope),
      ensureGenerationClearance: questionClearance(scope.userId, context.clearanceSessionId),
      questions: {
        ...createAgentQuestionLifecycle(resumeRuntime, sendQuestion),
        resume: {
          begin: () => beginResume(clearanceSessionId),
          toolCallId: question.toolCallId,
          question: question.question,
          answer: question.answer,
          stepOffset: (previous?.last ?? -1) + 1,
          priorSegments: stored.assistantSegments,
        },
      },
    });
    // A run that asks another question stays unbilled until it ends.
    await settleAgentRunChargeSafely(scope.runId);
  });
}

export async function recoverAgentQuestions() {
  for (const staged of await listOrphanQuestionContexts()) {
    try {
      const checkpoint = await readMastraQuestionCheckpoint(
        getMastraQuestionStorage(),
        staged.runId,
      );
      if (
        checkpoint?.toolCallId === staged.toolCallId &&
        (!staged.question || isDeepStrictEqual(staged.question, checkpoint.question))
      ) {
        await suspendAgentQuestion({
          ...staged,
          ...checkpoint,
          assistantSegments: staged.assistantSegments ?? [],
        });
      } else {
        const message = resumeFailureMessage("question_not_saved", copyLanguage(staged.context));
        const code = "AGENT_QUESTION_CHECKPOINT_MISSING";
        const segment: AgentMessageSegment = { type: "error", message, code, retryable: false };
        await failAgentRun({
          ...staged,
          expectedStagedToolCallId: staged.toolCallId,
          expectedStagedUpdatedAt: staged.stagedUpdatedAt,
          message,
          code,
          retryable: false,
          assistantSegments: [...(staged.assistantSegments ?? []), segment],
        });
      }
    } catch (err) {
      if (!(err instanceof AgentQuestionConflict)) {
        appLogger.error({ err, runId: staged.runId }, "Could not recover staged Agent question");
      }
    }
  }
  for (const scope of await listQuestionContinuations()) {
    try {
      await continueAgentQuestion(
        scope,
        questionResponseStream(scope, detachedStream),
        getDefaultAIService(),
      );
    } catch (err) {
      appLogger.error({ err, runId: scope.runId }, "Agent question recovery failed");
    }
  }
  const staleBefore = new Date(Date.now() - PENDING_QUESTION_TTL_MS);
  for (const scope of await listStalePendingQuestions(staleBefore)) {
    try {
      await expireStalePendingQuestion(scope, staleBefore);
    } catch (err) {
      if (!(err instanceof AgentQuestionConflict) && !(err instanceof AgentQuestionNotFound)) {
        appLogger.error({ err, runId: scope.runId }, "Could not expire stale Agent question");
      }
    }
  }
}
