import { isDeepStrictEqual } from "node:util";
import { zValidator } from "@hono/zod-validator";
import {
  agentQuestionAnswerRequestSchema,
  agentQuestionScopeSchema,
  ERROR_CODES,
  validateAgentQuestionAnswer,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { db } from "../../db";
import { projects } from "../../db/schema";
import { AgentChatRateLimitError } from "../../lib/agent-chat-rate-limit";
import { isAgentRunBalanceBlocked } from "../../lib/agent-run-billing";
import { agentClearanceSessionId } from "../../lib/generation-clearance-policy";
import { getSessionOrMock } from "../../lib/mock-session";
import { checkRateLimit } from "../../lib/rate-limit";
import { err, errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import {
  AgentQuestionConflict,
  AgentQuestionNotFound,
  type AgentQuestionScope,
  answerAgentQuestion,
  cancelAgentQuestion,
  getAgentQuestion,
  refreshAgentQuestion,
  type StoredAgentQuestion,
} from "./agent-question-persistence";
import { currentImageQuestionCandidates, revalidateImageQuestionAnswer } from "./image-edit-target";
import { loadQuestionCanvasContext } from "./question-canvas-context";
import {
  claimQuestionClientDelivery,
  listQuestionClientDeliveries,
  questionResponseStream,
} from "./question-client-delivery";
import { continueAgentQuestion, questionReceipt } from "./question-continuation";

const questions = new Hono();
questions.onError((err, c) => {
  if (err instanceof AgentChatRateLimitError) return err.response(c);
  if (err instanceof AgentQuestionNotFound) return errors.notFound(c, "Question not found");
  if (err instanceof AgentQuestionConflict)
    return errors.conflict(c, "The question has changed. Refresh the conversation.");
  throw err;
});

async function authorize(c: Context, projectId: string) {
  const session = await getSessionOrMock(c);
  if (!session) return { error: errors.unauthorized(c) } as const;
  const { error } = await verifyProjectAccess(c, projectId, session.user.id);
  if (error) return { error } as const;
  return { session } as const;
}

function response(stored: StoredAgentQuestion) {
  return {
    ...questionReceipt(stored),
    runStatus: stored.runStatus,
    canContinue:
      stored.needsContinuation && stored.attempts === 0 && stored.runStatus === "running",
    message: {
      id: stored.assistantMessageId,
      role: "assistant" as const,
      content: stored.assistantSegments,
      createdAt: stored.assistantCreatedAt.toISOString(),
      run: { runId: stored.question.runId, status: stored.runStatus },
    },
  };
}

questions.post("/get", zValidator("json", agentQuestionScopeSchema), async (c) => {
  const body = c.req.valid("json");
  const auth = await authorize(c, body.projectId);
  if (auth.error) return auth.error;
  const scope = { ...body, userId: auth.session.user.id };
  let stored = await getAgentQuestion(scope);
  if (!stored) return errors.notFound(c, "Question not found");
  const prompt = stored.question.question;
  if (
    stored.question.status === "pending" &&
    prompt.kind === "image" &&
    stored.context.canvasContext
  ) {
    const [project] = await db
      .select({ revision: projects.reviewRevision })
      .from(projects)
      .where(eq(projects.id, scope.projectId));
    if (project && project.revision !== stored.context.canvasRevision) {
      const latest = await loadQuestionCanvasContext(
        scope.projectId,
        scope.userId,
        stored.context.canvasContext,
      );
      if (!latest) return errors.notFound(c, "Project not found");
      const context = {
        ...stored.context,
        canvasContext: latest.canvasContext,
        canvasRevision: latest.revision,
      };
      const candidates = await currentImageQuestionCandidates(context, prompt.prompt);
      stored = await refreshAgentQuestion({
        ...scope,
        expectedPrompt: prompt,
        question: { ...prompt, candidates },
        context,
        expectedCanvasRevision: latest.revision,
      });
    }
  }
  const clientDeliveries =
    stored.needsContinuation && stored.attempts > 0
      ? await listQuestionClientDeliveries(scope)
      : [];
  return ok(c, { ...response(stored), clientDeliveries });
});

const claimSchema = agentQuestionScopeSchema.extend({ id: z.guid(), claimId: z.guid() });
questions.post("/claim-delivery", zValidator("json", claimSchema), async (c) => {
  const { id, claimId, ...body } = c.req.valid("json");
  const auth = await authorize(c, body.projectId);
  if (auth.error) return auth.error;
  const scope = { ...body, userId: auth.session.user.id };
  const delivery = await claimQuestionClientDelivery(scope, id, claimId, auth.session.session.id);
  return ok(c, { delivery });
});

function continuationResponse(
  c: Context,
  scope: AgentQuestionScope,
  stored: StoredAgentQuestion,
  clearanceSessionId: string | null,
) {
  c.header("X-Agent-Run-Id", scope.runId);
  return streamSSE(c, async (sse) => {
    const stream = questionResponseStream(scope, sse);
    if (!stored.attempts && stored.needsContinuation) {
      const run = await continueAgentQuestion(scope, stream, c.var.aiService, clearanceSessionId);
      if (run.claimed) return;
    }
    const latest = (await getAgentQuestion(scope)) ?? stored;
    await stream.writeSSE({ event: "question", data: JSON.stringify(questionReceipt(latest)) });
    if (latest.needsContinuation) {
      for (const notice of await listQuestionClientDeliveries(scope))
        await stream.writeSSE({ event: "question_client_delivery", data: JSON.stringify(notice) });
    }
  });
}

questions.post("/continue", zValidator("json", agentQuestionScopeSchema), async (c) => {
  const body = c.req.valid("json");
  const auth = await authorize(c, body.projectId);
  if (auth.error) return auth.error;
  const scope = { ...body, userId: auth.session.user.id };
  const limit = checkRateLimit(`agent-question-continue:${scope.userId}`, {
    windowMs: 60_000,
    maxRequests: 30,
  });
  if (limit.limited) {
    c.header("Retry-After", String(Math.max(1, Math.ceil(limit.resetMs / 1000))));
    return errors.tooManyRequests(c, "Too many continuation requests. Please try again later.");
  }
  const stored = await getAgentQuestion(scope);
  if (!stored) return errors.notFound(c, "Question not found");
  if (!stored.needsContinuation || stored.runStatus !== "running") return ok(c, response(stored));
  if (!stored.attempts && (await isAgentRunBalanceBlocked(scope.userId))) {
    return err(c, 402, "Insufficient balance", ERROR_CODES.INSUFFICIENT_BALANCE);
  }
  return continuationResponse(c, scope, stored, agentClearanceSessionId(auth.session.session.id));
});

questions.post("/cancel", zValidator("json", agentQuestionScopeSchema), async (c) => {
  const body = c.req.valid("json");
  const auth = await authorize(c, body.projectId);
  if (auth.error) return auth.error;
  return ok(c, response(await cancelAgentQuestion({ ...body, userId: auth.session.user.id })));
});

questions.post("/answer", zValidator("json", agentQuestionAnswerRequestSchema), async (c) => {
  const { answer, canvasContext, ...body } = c.req.valid("json");
  const auth = await authorize(c, body.projectId);
  if (auth.error) return auth.error;
  const userId = auth.session.user.id;
  const scope = { ...body, userId };
  const stored = await getAgentQuestion(scope);
  if (!stored) return errors.notFound(c, "Question not found");
  const question = stored.question.question;
  const validated = validateAgentQuestionAnswer(question, answer);
  if (stored.question.status !== "pending") {
    if (
      stored.question.status === "answered" &&
      isDeepStrictEqual(validated, stored.question.answer)
    )
      return ok(c, response(stored));
    return errors.conflict(c, "This question has already been resolved.");
  }
  if (validated === null) {
    return question.kind === "image"
      ? errors.conflict(c, "That image choice is no longer available.")
      : errors.badRequest(c, "Choose a valid answer to this question.");
  }

  // Answering continues the run, which needs a positive balance like starting one.
  if (await isAgentRunBalanceBlocked(userId)) {
    return err(c, 402, "Insufficient balance", ERROR_CODES.INSUFFICIENT_BALANCE);
  }

  const latest = await loadQuestionCanvasContext(scope.projectId, userId, canvasContext);
  if (!latest) return errors.notFound(c, "Project not found");
  const context = {
    ...stored.context,
    canvasContext: latest.canvasContext,
    canvasRevision: latest.revision,
    canvasShapeIds: latest.canvasContext.shapes.map((s) => s.id),
    clearanceSessionId: agentClearanceSessionId(auth.session.session.id),
  };
  if (question.kind === "image") {
    const candidate = question.candidates.find((item) => item.id === validated);
    if (!candidate || !(await revalidateImageQuestionAnswer(candidate, context, question.prompt))) {
      const candidates = await currentImageQuestionCandidates(context, question.prompt);
      await refreshAgentQuestion({
        ...scope,
        expectedPrompt: question,
        question: { ...question, candidates },
        context,
        expectedCanvasRevision: latest.revision,
      });
      return errors.conflict(
        c,
        "The selected image was changed, removed, or is no longer accessible.",
      );
    }
  }
  const accepted = await answerAgentQuestion({
    ...scope,
    answer: validated,
    expectedPrompt: question,
    context,
    expectedCanvasRevision: latest.revision,
  });
  return continuationResponse(c, scope, accepted, context.clearanceSessionId);
});
export default questions;
