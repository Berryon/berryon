import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type {
  AgentMessageSegment,
  AgentQuestion,
  AgentQuestionAnswer,
  AgentQuestionPrompt,
  AgentQuestionReceipt,
  AgentRunStatus,
} from "@repo/shared";
import { validateAgentQuestionAnswer } from "@repo/shared";
import { and, asc, desc, eq, gt, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
import { db } from "../../db";
import {
  agentEvents,
  agentMessages,
  agentRunQuestions,
  agentRuns,
  projects,
} from "../../db/schema";
import { admitAgentTurn, lockAgentChatQuota } from "../../lib/agent-chat-rate-limit";
import { publishRealtimeEvent } from "../../lib/realtime-bus";
import type { AgentQuestionRuntimeContext } from "./agent-question-context";
import { deleteMastraQuestionCheckpoint } from "./mastra-question-storage";

type RunScope = { runId: string; projectId: string; userId: string };
export type AgentQuestionScope = RunScope & { questionId: string };
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type QuestionRow = typeof agentRunQuestions.$inferSelect;

export const PENDING_QUESTION_TTL_MS = 24 * 60 * 60 * 1000;

export type StoredAgentQuestion = {
  question: AgentQuestion;
  context: AgentQuestionRuntimeContext;
  assistantMessageId: string;
  assistantCreatedAt: Date;
  assistantSegments: AgentMessageSegment[];
  runStatus: AgentRunStatus;
  projectId: string;
  userId: string;
  attempts: number;
  needsContinuation: boolean;
  updatedAt: Date;
};

export class AgentQuestionConflict extends Error {}
export class AgentQuestionNotFound extends Error {}

function scopeRun(scope: RunScope) {
  return and(
    eq(agentRuns.id, scope.runId),
    eq(agentRuns.projectId, scope.projectId),
    eq(agentRuns.userId, scope.userId),
  );
}

function serializeQuestion(row: QuestionRow): AgentQuestion {
  return {
    id: row.id,
    runId: row.runId,
    toolCallId: row.toolCallId,
    question: row.question,
    status: row.status,
    ...(row.answer !== null && { answer: row.answer }),
  };
}

async function lockRun(scope: RunScope, tx: Tx) {
  const [run] = await tx.select().from(agentRuns).where(scopeRun(scope)).for("update");
  if (!run) throw new AgentQuestionNotFound();
  return run;
}

function executionContext(stored: AgentQuestionRuntimeContext & { clientDeliveries?: unknown }) {
  const { clientDeliveries: _outbox, ...context } = stored;
  return context;
}

async function readQuestion(
  scope: AgentQuestionScope,
  connection: Pick<typeof db, "select">,
): Promise<StoredAgentQuestion | null> {
  const [row] = await connection
    .select({
      entry: agentRunQuestions,
      assistantMessageId: agentMessages.id,
      assistantCreatedAt: agentMessages.createdAt,
      assistantSegments: agentMessages.content,
      runStatus: agentRuns.status,
      userId: agentRuns.userId,
      projectId: agentRuns.projectId,
    })
    .from(agentRunQuestions)
    .innerJoin(agentRuns, eq(agentRunQuestions.runId, agentRuns.id))
    .innerJoin(agentMessages, eq(agentMessages.id, agentRuns.assistantMessageId))
    .where(and(scopeRun(scope), eq(agentRunQuestions.id, scope.questionId)));
  if (!row) return null;
  const { entry, ...rest } = row;
  return {
    ...rest,
    question: serializeQuestion(entry),
    context: executionContext(entry.context),
    attempts: entry.attempts,
    needsContinuation: entry.needsContinuation,
    updatedAt: entry.updatedAt,
  };
}

export function getAgentQuestion(scope: AgentQuestionScope) {
  return readQuestion(scope, db);
}

export async function stageAgentQuestionContext(
  scope: RunScope,
  context: AgentQuestionRuntimeContext,
  toolCallId: string,
  assistantSegments?: AgentMessageSegment[],
  question?: AgentQuestionPrompt,
) {
  await db.transaction(async (tx) => {
    const run = await lockRun(scope, tx);
    if (
      run.status !== "running" ||
      (run.stagedQuestion && run.stagedQuestion.toolCallId !== toolCallId)
    )
      throw new AgentQuestionConflict();
    if (run.stagedQuestion) {
      if (!isDeepStrictEqual(run.stagedQuestion.question, question))
        throw new AgentQuestionConflict();
      return;
    }
    let segments = assistantSegments;
    if (!segments && run.assistantMessageId) {
      const [message] = await tx
        .select({ content: agentMessages.content })
        .from(agentMessages)
        .where(eq(agentMessages.id, run.assistantMessageId));
      segments = message?.content;
    }
    const existing = await findSuspensionCall(tx, run.id, toolCallId);
    if (existing && !canReaskImage(existing, question, segments ?? []))
      throw new AgentQuestionConflict();
    await tx
      .update(agentRuns)
      .set({
        stagedQuestion: { toolCallId, context, question, assistantSegments: segments ?? [] },
        updatedAt: new Date(),
      })
      .where(eq(agentRuns.id, run.id));
  });
}

export async function listOrphanQuestionContexts(limit = 20) {
  const rows = await db
    .select({
      runId: agentRuns.id,
      projectId: agentRuns.projectId,
      userId: agentRuns.userId,
      stage: agentRuns.stagedQuestion,
      stagedUpdatedAt: agentRuns.updatedAt,
    })
    .from(agentRuns)
    .where(
      and(
        eq(agentRuns.status, "running"),
        isNotNull(agentRuns.stagedQuestion),
        lt(agentRuns.updatedAt, sql`now() - interval '2 minutes'`),
      ),
    )
    .orderBy(asc(agentRuns.updatedAt))
    .limit(limit);
  return rows.flatMap(({ stage, ...scope }) => (stage ? [{ ...scope, ...stage }] : []));
}

type QuestionInput = RunScope & {
  toolCallId: string;
  question: AgentQuestionPrompt;
  assistantSegments: AgentMessageSegment[];
  context: AgentQuestionRuntimeContext;
};

async function findSuspensionCall(tx: Tx, runId: string, toolCallId: string) {
  const [existing] = await tx
    .select()
    .from(agentRunQuestions)
    .where(and(eq(agentRunQuestions.runId, runId), eq(agentRunQuestions.toolCallId, toolCallId)))
    .orderBy(
      desc(eq(agentRunQuestions.status, "pending")),
      desc(agentRunQuestions.needsContinuation),
    )
    .limit(1);
  return existing;
}

function canReaskImage(
  row: QuestionRow,
  prompt: AgentQuestionPrompt | undefined,
  segments: AgentMessageSegment[],
) {
  return (
    row.status === "answered" &&
    row.needsContinuation &&
    row.attempts === 1 &&
    row.question.kind === "image" &&
    prompt?.kind === "image" &&
    !isDeepStrictEqual(row.question, prompt) &&
    segments.some(
      (segment) =>
        segment.type === "question" &&
        segment.question.id === row.id &&
        segment.question.status === "answered" &&
        isDeepStrictEqual(segment.question.answer, row.answer),
    )
  );
}

export function suspendAgentQuestion(
  input: QuestionInput,
): Promise<AgentQuestionReceipt & { duplicate?: true }> {
  return db.transaction(async (tx) => {
    const run = await lockRun(input, tx);
    const existing = await findSuspensionCall(tx, run.id, input.toolCallId);
    if (existing && run.assistantMessageId && existing.status === "pending")
      return {
        question: serializeQuestion(existing),
        assistantMessageId: run.assistantMessageId,
        duplicate: true,
      };
    if (
      run.status !== "running" ||
      (run.stagedQuestion &&
        (run.stagedQuestion.toolCallId !== input.toolCallId ||
          (run.stagedQuestion.question &&
            !isDeepStrictEqual(run.stagedQuestion.question, input.question)))) ||
      (existing &&
        !(
          run.stagedQuestion?.question &&
          canReaskImage(existing, input.question, run.stagedQuestion.assistantSegments) &&
          canReaskImage(existing, input.question, input.assistantSegments)
        ))
    )
      throw new AgentQuestionConflict();
    await tx
      .update(agentRunQuestions)
      .set({
        needsContinuation: false,
        context: sql`${agentRunQuestions.context} - 'clientDeliveries'`,
      })
      .where(
        and(eq(agentRunQuestions.runId, run.id), eq(agentRunQuestions.needsContinuation, true)),
      );
    return persistPendingQuestion(tx, run, input);
  });
}

async function persistPendingQuestion(
  tx: Tx,
  run: typeof agentRuns.$inferSelect,
  input: QuestionInput,
): Promise<AgentQuestionReceipt> {
  const [entry] = await tx
    .insert(agentRunQuestions)
    .values({
      runId: run.id,
      toolCallId: input.toolCallId,
      question: input.question,
      context: input.context,
    })
    .returning();
  const question = serializeQuestion(entry);
  const content: AgentMessageSegment[] = [
    ...input.assistantSegments,
    { type: "question", question },
  ];
  let assistantMessageId = run.assistantMessageId;
  if (assistantMessageId) {
    await tx.update(agentMessages).set({ content }).where(eq(agentMessages.id, assistantMessageId));
  } else {
    const [message] = await tx
      .insert(agentMessages)
      .values({
        projectId: run.projectId,
        userId: run.userId,
        role: "assistant",
        content,
      })
      .returning({ id: agentMessages.id });
    assistantMessageId = message.id;
  }
  await tx
    .update(agentRuns)
    .set({
      assistantMessageId,
      status: "awaiting_input",
      stagedQuestion: null,
      acceptsSteering: false,
      updatedAt: new Date(),
    })
    .where(eq(agentRuns.id, run.id));
  await tx.insert(agentEvents).values({
    runId: run.id,
    userId: run.userId,
    projectId: run.projectId,
    type: "question",
    payload: { question, assistantMessageId },
  });
  return { question, assistantMessageId };
}

async function checkCanvasRevision(tx: Tx, projectId: string, expected: number) {
  const [project] = await tx
    .select({ revision: projects.reviewRevision })
    .from(projects)
    .where(eq(projects.id, projectId))
    .for("share");
  if (project?.revision !== expected) throw new AgentQuestionConflict();
}

export function reopenChangedImageQuestion(
  scope: AgentQuestionScope,
  question: Extract<AgentQuestionPrompt, { kind: "image" }>,
  context: AgentQuestionRuntimeContext,
  expectedCanvasRevision: number,
): Promise<AgentQuestionReceipt> {
  return db.transaction(async (tx) => {
    const run = await lockRun(scope, tx);
    const stored = await readQuestion(scope, tx);
    if (!stored) throw new AgentQuestionNotFound();
    if (
      run.status !== "running" ||
      run.stagedQuestion ||
      stored.question.status !== "answered" ||
      stored.question.question.kind !== "image" ||
      stored.attempts !== 0
    )
      throw new AgentQuestionConflict();
    await checkCanvasRevision(tx, run.projectId, expectedCanvasRevision);
    const [retired] = await tx
      .update(agentRunQuestions)
      .set({
        needsContinuation: false,
        context: sql`${agentRunQuestions.context} - 'clientDeliveries'`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(agentRunQuestions.id, scope.questionId),
          eq(agentRunQuestions.needsContinuation, true),
        ),
      )
      .returning({ id: agentRunQuestions.id });
    if (!retired) throw new AgentQuestionConflict();
    return persistPendingQuestion(tx, run, {
      ...scope,
      context,
      question,
      toolCallId: stored.question.toolCallId,
      assistantSegments: stored.assistantSegments,
    });
  });
}

type CanvasFence = { expectedCanvasRevision?: number; context?: AgentQuestionRuntimeContext };

type QuestionChange =
  | ({
      kind: "answer";
      answer: AgentQuestionAnswer;
      expectedPrompt: AgentQuestionPrompt;
    } & CanvasFence)
  | { kind: "cancel"; staleBefore?: Date }
  | ({
      kind: "refresh";
      expectedPrompt: AgentQuestionPrompt;
      question: AgentQuestionPrompt;
    } & CanvasFence);

async function changeQuestion(
  scope: AgentQuestionScope,
  change: QuestionChange,
): Promise<StoredAgentQuestion> {
  return db.transaction(async (tx) => {
    if (change.kind === "answer") await lockAgentChatQuota(tx, scope.userId);
    const run = await lockRun(scope, tx);
    const stored = await readQuestion(scope, tx);
    if (!stored) throw new AgentQuestionNotFound();
    const { question } = stored;
    const answer =
      change.kind === "answer"
        ? validateAgentQuestionAnswer(question.question, change.answer)
        : null;
    if (question.status !== "pending") {
      if (
        (change.kind === "cancel" && question.status === "cancelled") ||
        (change.kind === "answer" &&
          question.status === "answered" &&
          isDeepStrictEqual(answer, question.answer))
      )
        return stored;
      throw new AgentQuestionConflict();
    }
    if (
      run.status !== "awaiting_input" ||
      (change.kind === "cancel" && change.staleBefore && stored.updatedAt >= change.staleBefore) ||
      (change.kind !== "cancel" && !isDeepStrictEqual(change.expectedPrompt, question.question))
    )
      throw new AgentQuestionConflict();
    if (change.kind !== "cancel" && change.expectedCanvasRevision !== undefined) {
      await checkCanvasRevision(tx, run.projectId, change.expectedCanvasRevision);
    }
    if (change.kind === "refresh" && isDeepStrictEqual(change.question, question.question)) {
      if (change.context) {
        await tx
          .update(agentRunQuestions)
          .set({ context: change.context })
          .where(eq(agentRunQuestions.id, question.id));
      }
      return { ...stored, context: change.context ?? stored.context };
    }
    const updates: Partial<typeof agentRunQuestions.$inferInsert> = { updatedAt: new Date() };
    if (change.kind !== "cancel" && change.context) updates.context = change.context;
    let runStatus = run.status as AgentRunStatus;
    switch (change.kind) {
      case "answer":
        if (answer === null) throw new AgentQuestionConflict();
        await admitAgentTurn(tx, scope.userId, "answer");
        updates.answer = answer;
        updates.status = "answered";
        updates.needsContinuation = true;
        runStatus = "running";
        break;
      case "cancel":
        updates.status = "cancelled";
        runStatus = "cancelled";
        await deleteMastraQuestionCheckpoint(scope.runId, tx);
        break;
      case "refresh":
        updates.question = change.question;
        break;
    }
    const [entry] = await tx
      .update(agentRunQuestions)
      .set(updates)
      .where(eq(agentRunQuestions.id, question.id))
      .returning();
    const updatedQuestion = serializeQuestion(entry);
    const assistantSegments = stored.assistantSegments.map((segment) =>
      segment.type === "question" && segment.question.id === question.id
        ? { ...segment, question: updatedQuestion }
        : segment,
    );
    await tx
      .update(agentMessages)
      .set({ content: assistantSegments })
      .where(eq(agentMessages.id, stored.assistantMessageId));
    await tx
      .update(agentRuns)
      .set({ status: runStatus, updatedAt: new Date() })
      .where(eq(agentRuns.id, run.id));
    await tx.insert(agentEvents).values({
      runId: run.id,
      userId: run.userId,
      projectId: run.projectId,
      type: "question",
      payload: { question: updatedQuestion, assistantMessageId: stored.assistantMessageId },
    });
    return {
      ...stored,
      runStatus,
      question: updatedQuestion,
      assistantSegments,
      context: executionContext(entry.context),
      needsContinuation: entry.needsContinuation,
      updatedAt: entry.updatedAt,
    };
  });
}

export async function answerAgentQuestion(
  input: AgentQuestionScope &
    CanvasFence & { answer: AgentQuestionAnswer; expectedPrompt: AgentQuestionPrompt },
) {
  const result = await changeQuestion(input, {
    ...input,
    kind: "answer",
  });
  publishRealtimeEvent({
    kind: "agent_question",
    projectId: result.projectId,
    runId: result.question.runId,
    questionId: result.question.id,
    status: result.question.status,
  });
  return result;
}

export async function cancelAgentQuestion(scope: AgentQuestionScope) {
  const result = await changeQuestion(scope, { kind: "cancel" });
  publishRealtimeEvent({
    kind: "agent_question",
    projectId: result.projectId,
    runId: result.question.runId,
    questionId: result.question.id,
    status: result.question.status,
  });
  return result;
}

export async function expireStalePendingQuestion(
  scope: AgentQuestionScope,
  staleBefore = new Date(Date.now() - PENDING_QUESTION_TTL_MS),
) {
  const result = await changeQuestion(scope, { kind: "cancel", staleBefore });
  publishRealtimeEvent({
    kind: "agent_question",
    projectId: result.projectId,
    runId: result.question.runId,
    questionId: result.question.id,
    status: result.question.status,
  });
  return result;
}

export function listStalePendingQuestions(
  staleBefore = new Date(Date.now() - PENDING_QUESTION_TTL_MS),
  limit = 20,
): Promise<AgentQuestionScope[]> {
  return db
    .select({
      runId: agentRuns.id,
      projectId: agentRuns.projectId,
      userId: agentRuns.userId,
      questionId: agentRunQuestions.id,
    })
    .from(agentRunQuestions)
    .innerJoin(agentRuns, eq(agentRuns.id, agentRunQuestions.runId))
    .where(
      and(
        eq(agentRunQuestions.status, "pending"),
        eq(agentRuns.status, "awaiting_input"),
        lt(agentRunQuestions.updatedAt, staleBefore),
      ),
    )
    .orderBy(asc(agentRunQuestions.updatedAt))
    .limit(limit);
}

export async function refreshAgentQuestion(
  input: AgentQuestionScope &
    CanvasFence & {
      expectedPrompt: AgentQuestionPrompt;
      question: AgentQuestionPrompt;
    },
) {
  const result = await changeQuestion(input, {
    ...input,
    kind: "refresh",
  });
  publishRealtimeEvent({
    kind: "agent_question",
    projectId: result.projectId,
    runId: result.question.runId,
    questionId: result.question.id,
    status: result.question.status,
  });
  return result;
}

export function listQuestionContinuations(limit = 20): Promise<AgentQuestionScope[]> {
  return db
    .select({
      runId: agentRuns.id,
      projectId: agentRuns.projectId,
      userId: agentRuns.userId,
      questionId: agentRunQuestions.id,
    })
    .from(agentRunQuestions)
    .innerJoin(agentRuns, eq(agentRuns.id, agentRunQuestions.runId))
    .where(
      and(
        eq(agentRunQuestions.needsContinuation, true),
        eq(agentRuns.status, "running"),
        isNull(agentRuns.stagedQuestion),
        or(
          gt(agentRunQuestions.attempts, 0),
          sql`(${agentRunQuestions.context}->>'waitForCanvasActionAcknowledgements' IS DISTINCT FROM 'true' AND ${agentRunQuestions.context}->>'clearanceSessionId' IS NULL)`,
        ),
        lt(agentRunQuestions.updatedAt, sql`now() - interval '15 seconds'`),
      ),
    )
    .orderBy(asc(agentRunQuestions.updatedAt))
    .limit(limit);
}

const QUESTION_CONTINUATION_LEASE_MS = 3 * 60 * 1000;

export async function withQuestionContinuation<T>(
  scope: AgentQuestionScope,
  execute: (
    stored: StoredAgentQuestion,
    beginResume: (clearanceSessionId?: string | null) => Promise<void>,
  ) => Promise<T>,
): Promise<{ claimed: false } | { claimed: true; result: T }> {
  const leaseId = randomUUID();
  const now = new Date();
  const leaseExpiresAt = new Date(now.getTime() + QUESTION_CONTINUATION_LEASE_MS);

  // Claim a short-lived lease inside a brief transaction so LLM streaming never
  // holds an open PostgreSQL transaction or pins VACUUM xmin.
  const stored = await db.transaction(async (tx) => {
    const run = await lockRun(scope, tx);
    if (run.status !== "running" || run.stagedQuestion) return null;
    const [claimed] = await tx
      .update(agentRunQuestions)
      .set({
        continuationLeaseId: leaseId,
        continuationLeaseExpiresAt: leaseExpiresAt,
        updatedAt: now,
      })
      .where(
        and(
          eq(agentRunQuestions.runId, run.id),
          eq(agentRunQuestions.id, scope.questionId),
          eq(agentRunQuestions.needsContinuation, true),
          or(
            isNull(agentRunQuestions.continuationLeaseExpiresAt),
            lte(agentRunQuestions.continuationLeaseExpiresAt, now),
          ),
        ),
      )
      .returning({ id: agentRunQuestions.id });
    if (!claimed) return null;
    return readQuestion(scope, tx);
  });

  if (!stored) return { claimed: false as const };

  const beginResume = async (clearanceSessionId?: string | null) => {
    const [marked] = await db
      .update(agentRunQuestions)
      .set({
        attempts: 1,
        updatedAt: new Date(),
        ...(clearanceSessionId !== undefined && {
          context: sql`jsonb_set(${agentRunQuestions.context}, '{clearanceSessionId}', ${JSON.stringify(clearanceSessionId)}::jsonb)`,
        }),
      })
      .where(
        and(
          eq(agentRunQuestions.id, scope.questionId),
          eq(agentRunQuestions.runId, scope.runId),
          eq(agentRunQuestions.needsContinuation, true),
          eq(agentRunQuestions.attempts, 0),
          eq(agentRunQuestions.continuationLeaseId, leaseId),
        ),
      )
      .returning({ id: agentRunQuestions.id });
    if (!marked) throw new AgentQuestionConflict();
  };

  try {
    return { claimed: true as const, result: await execute(stored, beginResume) };
  } finally {
    await db
      .update(agentRunQuestions)
      .set({ continuationLeaseId: null, continuationLeaseExpiresAt: null })
      .where(
        and(
          eq(agentRunQuestions.id, scope.questionId),
          eq(agentRunQuestions.continuationLeaseId, leaseId),
        ),
      )
      .catch(() => undefined);
  }
}
