import type { AgentMessageSegment, AgentRunTerminalStatus, AgentSkillSnapshot } from "@repo/shared";
import { and, desc, eq, isNull, lt, notExists, sql } from "drizzle-orm";
import { db } from "../../db";
import {
  agentEvents,
  agentMessages,
  agentRunInputs,
  agentRunQuestions,
  agentRuns,
} from "../../db/schema";
import { admitAgentTurn, lockAgentChatQuota } from "../../lib/agent-chat-rate-limit";
import { initialAgentRunBillingStatus } from "../../lib/agent-run-billing";
import { pinRunRoute } from "../../lib/desktop-ai-routing";
import { publishRealtimeEvent } from "../../lib/realtime-bus";
import { supersedeProjectPendingQuestionsTx } from "./agent-question-persistence";
import { deleteMastraQuestionCheckpoint } from "./mastra-question-storage";

interface PersistedMessageInput {
  text: string;
  content: AgentMessageSegment[];
}

interface StartAgentRunInput {
  onCreated?: (
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
    runId: string,
  ) => Promise<void>;
  runId?: string;
  projectId: string;
  userId: string;
  model: string;
  requestId?: string;
  selectedSkillId: string | null;
  skillSnapshot?: AgentSkillSnapshot;
  clientSubmissionId?: string;
  existingUserMessageId?: string;
  userMessage: PersistedMessageInput;
  assistantCompletion?: PersistedMessageInput;
  // Either the legacy inline snapshot or an R2-backed reference
  // { r2Key, size } written by agent-log-store.
  requestSnapshot?: Record<string, unknown> | { r2Key: string; size: number } | null;
}

interface FinalizeAgentRunInput {
  runId: string;
  projectId: string;
  userId: string;
  status: AgentRunTerminalStatus;
  assistantSegments: AgentMessageSegment[];
  expectedStagedToolCallId?: string;
  expectedStagedUpdatedAt?: Date;
}

interface FailAgentRunInput {
  runId: string;
  projectId: string;
  userId: string;
  message: string;
  code?: string;
  retryable?: boolean;
  expectedStagedToolCallId?: string;
  expectedStagedUpdatedAt?: Date;
  assistantSegments?: AgentMessageSegment[];
}

export type FinalizeAgentRunResult =
  | { status: "finalized"; assistantMessageId: string | null }
  | { status: "already_finalized"; assistantMessageId: string | null }
  | { status: "deleted" };

export type FailAgentRunResult =
  | { status: "failed" }
  | { status: "already_finalized" }
  | { status: "deleted" };
const AGENT_RUN_STALE_AFTER_MS = 120_000;

function resolveAgentRunReleaseVersion(): string | null {
  const { SENTRY_RELEASE, RAILWAY_GIT_COMMIT_SHA, GITHUB_SHA } = process.env;
  for (const value of [SENTRY_RELEASE, RAILWAY_GIT_COMMIT_SHA, GITHUB_SHA]) {
    const candidate = value?.trim();
    if (candidate && /^[a-f\d]{7,64}$/i.test(candidate)) {
      return candidate.toLowerCase();
    }
  }
  return null;
}

export async function startAgentRun(input: StartAgentRunInput) {
  const userMessageCreatedAt = new Date();
  const assistantMessageCreatedAt = new Date(userMessageCreatedAt.getTime() + 1);

  const { result, supersededQuestions } = await db.transaction(async (tx) => {
    if (input.clientSubmissionId) {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${input.userId}:${input.projectId}:${input.clientSubmissionId}`}, 0))`,
      );
      const [steered] = await tx
        .select({
          runId: agentRunInputs.runId,
          userMessageId: agentRunInputs.userMessageId,
          status: agentRuns.status,
        })
        .from(agentRunInputs)
        .innerJoin(agentRuns, eq(agentRuns.id, agentRunInputs.runId))
        .where(
          and(
            eq(agentRunInputs.userId, input.userId),
            eq(agentRunInputs.projectId, input.projectId),
            eq(agentRunInputs.clientSubmissionId, input.clientSubmissionId),
          ),
        );
      if (steered)
        return {
          result: {
            runId: steered.runId,
            userMessageId: steered.userMessageId ?? "",
            duplicate: true as const,
            status: steered.status,
          },
          supersededQuestions: [],
        };
      const [existing] = await tx
        .select({
          runId: agentRuns.id,
          userMessageId: agentRuns.userMessageId,
          status: agentRuns.status,
        })
        .from(agentRuns)
        .where(
          and(
            eq(agentRuns.userId, input.userId),
            eq(agentRuns.projectId, input.projectId),
            eq(agentRuns.clientSubmissionId, input.clientSubmissionId),
          ),
        );
      if (existing)
        return {
          result: {
            runId: existing.runId,
            userMessageId: existing.userMessageId ?? "",
            duplicate: true as const,
            status: existing.status,
          },
          supersededQuestions: [],
        };
    }
    await lockAgentChatQuota(tx, input.userId);
    await admitAgentTurn(tx, input.userId, "run");
    const supersededQuestions = await supersedeProjectPendingQuestionsTx(tx, {
      userId: input.userId,
      projectId: input.projectId,
      now: userMessageCreatedAt,
    });
    const staleRuns = await tx
      .update(agentRuns)
      .set({ status: "failed", acceptsSteering: false, updatedAt: userMessageCreatedAt })
      .where(
        and(
          eq(agentRuns.projectId, input.projectId),
          eq(agentRuns.userId, input.userId),
          eq(agentRuns.status, "running"),
          isNull(agentRuns.stagedQuestion),
          notExists(
            tx
              .select({ id: agentRunQuestions.id })
              .from(agentRunQuestions)
              .where(
                and(
                  eq(agentRunQuestions.runId, agentRuns.id),
                  eq(agentRunQuestions.needsContinuation, true),
                ),
              ),
          ),
          lt(
            agentRuns.updatedAt,
            new Date(userMessageCreatedAt.getTime() - AGENT_RUN_STALE_AFTER_MS),
          ),
        ),
      )
      .returning({ id: agentRuns.id });
    if (staleRuns.length > 0) {
      await tx.insert(agentEvents).values(
        staleRuns.map(({ id }) => ({
          runId: id,
          projectId: input.projectId,
          userId: input.userId,
          type: "error" as const,
          payload: { message: "Agent run expired before completion", retryable: true },
        })),
      );
    }

    const [userMessage] = input.existingUserMessageId
      ? [{ id: input.existingUserMessageId }]
      : await tx
          .insert(agentMessages)
          .values({
            projectId: input.projectId,
            userId: input.userId,
            role: "user",
            content: input.userMessage.content,
            createdAt: userMessageCreatedAt,
          })
          .returning({ id: agentMessages.id });

    let assistantMessageId: string | null = null;
    if (input.assistantCompletion) {
      const [assistantMessage] = await tx
        .insert(agentMessages)
        .values({
          projectId: input.projectId,
          userId: input.userId,
          role: "assistant",
          content: input.assistantCompletion.content,
          createdAt: assistantMessageCreatedAt,
        })
        .returning({ id: agentMessages.id });
      assistantMessageId = assistantMessage.id;
    }

    const [agentRun] = await tx
      .insert(agentRuns)
      .values({
        ...(input.runId ? { id: input.runId } : {}),
        projectId: input.projectId,
        userId: input.userId,
        status: input.assistantCompletion ? "completed" : "running",
        userMessageId: userMessage.id,
        assistantMessageId,
        selectedSkillId: input.selectedSkillId,
        skillSnapshot: input.skillSnapshot,
        clientSubmissionId: input.clientSubmissionId,
        model: input.model,
        requestId: input.requestId,
        releaseVersion: resolveAgentRunReleaseVersion(),
        billingStatus: initialAgentRunBillingStatus(),
        ...(input.requestSnapshot ? { requestSnapshot: input.requestSnapshot } : {}),
      })
      .returning({ id: agentRuns.id });

    await pinRunRoute(tx, agentRun.id);
    await input.onCreated?.(tx, agentRun.id);
    await tx.insert(agentEvents).values([
      {
        runId: agentRun.id,
        projectId: input.projectId,
        userId: input.userId,
        type: "text_segment",
        payload: { role: "user", text: input.userMessage.text },
        ...(input.assistantCompletion ? { createdAt: userMessageCreatedAt } : {}),
      },
      ...(input.assistantCompletion
        ? [
            {
              runId: agentRun.id,
              projectId: input.projectId,
              userId: input.userId,
              type: "text_segment" as const,
              payload: { role: "assistant" as const, text: input.assistantCompletion.text },
              createdAt: assistantMessageCreatedAt,
            },
          ]
        : []),
    ]);

    return {
      result: {
        runId: agentRun.id,
        userMessageId: userMessage.id,
        duplicate: false as const,
        status: null,
      },
      supersededQuestions,
    };
  });

  for (const question of supersededQuestions) {
    publishRealtimeEvent({ kind: "agent_question", ...question });
  }
  return result;
}

export async function finalizeAgentRun(
  input: FinalizeAgentRunInput,
): Promise<FinalizeAgentRunResult> {
  return db.transaction(async (tx) => {
    const runScope = and(
      eq(agentRuns.id, input.runId),
      eq(agentRuns.projectId, input.projectId),
      eq(agentRuns.userId, input.userId),
    );
    const [existingRun] = await tx.select().from(agentRuns).where(runScope).for("update");
    if (!existingRun) return { status: "deleted" };
    if (
      existingRun.status !== "running" ||
      (input.expectedStagedToolCallId &&
        existingRun.stagedQuestion?.toolCallId !== input.expectedStagedToolCallId) ||
      (input.expectedStagedUpdatedAt &&
        existingRun.updatedAt.getTime() !== input.expectedStagedUpdatedAt.getTime())
    )
      return { status: "already_finalized", assistantMessageId: existingRun.assistantMessageId };
    if (existingRun.stagedQuestion || existingRun.assistantMessageId)
      await deleteMastraQuestionCheckpoint(input.runId, tx);
    await tx
      .update(agentRuns)
      .set({
        stagedQuestion: null,
        status: input.status,
        acceptsSteering: false,
        updatedAt: new Date(),
      })
      .where(runScope);

    if (existingRun.assistantMessageId) {
      const assistantMessageId = existingRun.assistantMessageId;
      // A failure before the resume runtime rebuilds its segments must retain the answered card.
      if (input.assistantSegments.length > 0) {
        const [message] = await tx
          .select({ content: agentMessages.content })
          .from(agentMessages)
          .where(eq(agentMessages.id, assistantMessageId));
        const includesQuestions = input.assistantSegments.some(
          (segment) => segment.type === "question",
        );
        const content = includesQuestions
          ? input.assistantSegments
          : [...message.content, ...input.assistantSegments];
        await tx
          .update(agentMessages)
          .set({ content })
          .where(eq(agentMessages.id, assistantMessageId));
      }
      await tx
        .update(agentRunQuestions)
        .set({
          needsContinuation: false,
          context: sql`${agentRunQuestions.context} - 'clientDeliveries'`,
        })
        .where(
          and(
            eq(agentRunQuestions.runId, input.runId),
            eq(agentRunQuestions.needsContinuation, true),
          ),
        );
      return { status: "finalized", assistantMessageId };
    }

    let assistantMessageId: string | null = null;
    if (input.assistantSegments.length > 0 || input.status !== "completed") {
      let assistantMessageCreatedAt = new Date();
      const [lastMessage] = await tx
        .select({ createdAt: agentMessages.createdAt })
        .from(agentMessages)
        .where(eq(agentMessages.projectId, input.projectId))
        .orderBy(desc(agentMessages.createdAt))
        .limit(1);
      if (lastMessage && assistantMessageCreatedAt <= lastMessage.createdAt) {
        assistantMessageCreatedAt = new Date(lastMessage.createdAt.getTime() + 1);
      }

      const [assistantMessage] = await tx
        .insert(agentMessages)
        .values({
          projectId: input.projectId,
          userId: input.userId,
          role: "assistant",
          content: input.assistantSegments,
          createdAt: assistantMessageCreatedAt,
        })
        .returning({ id: agentMessages.id });
      assistantMessageId = assistantMessage.id;

      await tx.update(agentRuns).set({ assistantMessageId }).where(runScope);
    }

    return { status: "finalized", assistantMessageId };
  });
}

export async function failAgentRun(input: FailAgentRunInput): Promise<FailAgentRunResult> {
  const finalization = await finalizeAgentRun({
    runId: input.runId,
    projectId: input.projectId,
    userId: input.userId,
    status: "failed",
    expectedStagedToolCallId: input.expectedStagedToolCallId,
    expectedStagedUpdatedAt: input.expectedStagedUpdatedAt,
    assistantSegments: input.assistantSegments ?? [],
  });
  if (finalization.status === "deleted") return { status: "deleted" };
  if (finalization.status === "already_finalized") return { status: "already_finalized" };

  const lastText = input.assistantSegments
    ?.filter((segment) => segment.type === "text")
    .at(-1)?.content;
  const failureText = lastText === `Error: ${input.message}` ? lastText : undefined;
  await db.insert(agentEvents).values([
    ...(failureText
      ? [
          {
            runId: input.runId,
            projectId: input.projectId,
            userId: input.userId,
            type: "text_segment" as const,
            payload: { role: "assistant" as const, text: failureText },
          },
        ]
      : []),
    {
      runId: input.runId,
      projectId: input.projectId,
      userId: input.userId,
      type: "error",
      payload: {
        message: input.message,
        ...(input.code ? { code: input.code } : {}),
        retryable: input.retryable ?? true,
      },
    },
  ]);

  return { status: "failed" };
}
