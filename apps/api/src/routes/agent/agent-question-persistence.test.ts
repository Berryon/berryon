import { randomUUID } from "node:crypto";
import type { AgentQuestionPrompt } from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../../db";
import {
  agentEvents,
  agentMessages,
  agentRunQuestions,
  agentRuns,
  mastraWorkflowSnapshots,
} from "../../db/schema";
import { agentChatRateLimit } from "../../lib/agent-chat-rate-limit";
import { type RealtimeEvent, subscribeProjectEvents } from "../../lib/realtime-bus";
import { createTestProject, createTestUser } from "../../test/setup";
import type { AgentQuestionRuntimeContext } from "./agent-question-context";
import {
  AgentQuestionConflict,
  answerAgentQuestion,
  cancelAgentQuestion,
  expireStalePendingQuestion,
  getAgentQuestion,
  listOrphanQuestionContexts,
  listQuestionContinuations,
  listStalePendingQuestions,
  refreshAgentQuestion,
  reopenChangedImageQuestion,
  stageAgentQuestionContext,
  suspendAgentQuestion,
  withQuestionContinuation,
} from "./agent-question-persistence";
import { failAgentRun, finalizeAgentRun, startAgentRun } from "./agent-run-persistence";
import { createAgentSteeringController } from "./agent-steering-controller";
import { acceptAgentSteering } from "./agent-steering-persistence";
import { getMastraQuestionStorage } from "./mastra-question-storage";
import { recoverAgentQuestions } from "./question-continuation";

async function createRun() {
  const { id: userId } = await createTestUser();
  const { id: projectId } = await createTestProject(userId);
  const { runId } = await startAgentRun({
    userId,
    projectId,
    selectedSkillId: null,
    model: "test",
    userMessage: { text: "Edit", content: [{ type: "text", content: "Edit" }] },
  });
  const scope = { userId, projectId, runId };
  const context: AgentQuestionRuntimeContext = {
    ...scope,
    modelChoice: "deepseek-v4-flash-vision",
    identity: { model: "deepseek-flash", protocol: "openai-responses", provider: "deepseek" },
    clearanceSessionId: null,
    request: {
      tools: [],
      initialMessages: [],
      system: [],
      disableParallelToolCalls: true,
      maxOutputTokens: 20,
    },
    userMessage: "Edit",
  };
  return { scope, context };
}

const prompt: AgentQuestionPrompt = {
  kind: "single",
  prompt: "Which size?",
  options: ["Large", "Small"],
};

async function createQuestion() {
  const { scope, context } = await createRun();
  const { question, assistantMessageId } = await suspendAgentQuestion({
    ...scope,
    context,
    toolCallId: "ask-1",
    question: prompt,
    assistantSegments: [],
  });
  return { scope: { ...scope, questionId: question.id }, context, assistantMessageId };
}

describe("durable agent questions", () => {
  it("accepts one competing answer and records one receipt and one resumable action", async () => {
    const { scope, assistantMessageId } = await createQuestion();
    await db.execute(sql`insert into agent_runs (user_id, project_id)
      select ${scope.userId}, ${scope.projectId} from generate_series(1,28)`);
    const choices = await Promise.allSettled(
      ["Large", "Small"].map((answer) =>
        answerAgentQuestion({ ...scope, answer, expectedPrompt: prompt }),
      ),
    );
    expect(choices.filter((choice) => choice.status === "fulfilled")).toHaveLength(1);
    expect(await agentChatRateLimit(scope.userId)).not.toBeNull();
    const winner = await getAgentQuestion(scope);
    expect(winner?.question.status).toBe("answered");
    await expect(
      answerAgentQuestion({ ...scope, answer: winner!.question.answer!, expectedPrompt: prompt }),
    ).resolves.toEqual(winner);
    await expect(cancelAgentQuestion(scope)).rejects.toBeInstanceOf(AgentQuestionConflict);
    expect(await getAgentQuestion({ ...scope, userId: "other-user" })).toBeNull();

    await expect(listQuestionContinuations()).resolves.toEqual([]);
    await db
      .update(agentRunQuestions)
      .set({ updatedAt: sql`now() - interval '16 seconds'` })
      .where(eq(agentRunQuestions.id, scope.questionId));
    await expect(listQuestionContinuations()).resolves.toEqual([scope]);
    const first = withQuestionContinuation(scope, async (row) => {
      expect(row.attempts).toBe(0);
      await expect(
        withQuestionContinuation(scope, async () => {
          throw new Error("duplicate execution");
        }),
      ).resolves.toEqual({ claimed: false });
      throw new Error("interrupted preflight");
    });
    await expect(first).rejects.toThrow("interrupted preflight");
    expect((await getAgentQuestion(scope))?.attempts).toBe(0);
    await expect(
      withQuestionContinuation(scope, async (row, beginResume) => {
        expect(row.attempts).toBe(0);
        await beginResume();
        throw new Error("interrupted SDK execution");
      }),
    ).rejects.toThrow("interrupted SDK execution");
    await withQuestionContinuation(scope, async (row, beginResume) => {
      expect(row.attempts).toBe(1);
      await expect(beginResume()).rejects.toBeInstanceOf(AgentQuestionConflict);
      await finalizeAgentRun({
        ...scope,
        status: "completed",
        assistantSegments: [...row.assistantSegments, { type: "text", content: "Done" }],
      });
    });
    expect(await withQuestionContinuation(scope, async () => 0)).toEqual({ claimed: false });
    const [message] = await db
      .select()
      .from(agentMessages)
      .where(eq(agentMessages.id, assistantMessageId));
    expect(message.content).toMatchObject([
      { type: "question", question: { status: "answered" } },
      { type: "text", content: "Done" },
    ]);
    const events = await db.select().from(agentEvents).where(eq(agentEvents.type, "question"));
    expect(events).toHaveLength(2);
  });

  it.each([
    { waitForCanvasActionAcknowledgements: true },
    { clearanceSessionId: "previous-session" },
  ])(
    "parks unstarted browser-dependent answers and preserves active delivery state during reattachment",
    async (constraint) => {
      const { scope, context } = await createQuestion();
      await answerAgentQuestion({
        ...scope,
        expectedPrompt: prompt,
        answer: "Large",
        context: { ...context, ...constraint },
      });
      await db
        .update(agentRunQuestions)
        .set({
          context: sql`jsonb_set(${agentRunQuestions.context},'{clientDeliveries}','[{}]'::jsonb)`,
          updatedAt: sql`now()-interval '2 minutes'`,
        })
        .where(eq(agentRunQuestions.id, scope.questionId));
      expect(await listQuestionContinuations()).toEqual([]);
      await withQuestionContinuation(scope, async (stored, beginResume) => {
        expect(stored.context).not.toHaveProperty("clientDeliveries");
        await beginResume("current-session");
        const [row] = await db
          .select()
          .from(agentRunQuestions)
          .where(eq(agentRunQuestions.id, scope.questionId));
        expect(row.context).toMatchObject({
          clearanceSessionId: "current-session",
          clientDeliveries: [{}],
        });
      });
      await db
        .update(agentRunQuestions)
        .set({ updatedAt: sql`now()-interval '2 minutes'` })
        .where(eq(agentRunQuestions.id, scope.questionId));
      expect(await listQuestionContinuations()).toEqual([scope]);
      await finalizeAgentRun({ ...scope, status: "failed", assistantSegments: [] });
      const [terminal] = await db
        .select()
        .from(agentRunQuestions)
        .where(eq(agentRunQuestions.id, scope.questionId));
      expect(terminal.context).not.toHaveProperty("clientDeliveries");
      expect((await getAgentQuestion(scope))?.needsContinuation).toBe(false);
    },
  );

  it("checks prompt and canvas revision before accepting, cancels pending checkpoints atomically", async () => {
    const { scope } = await createQuestion();
    await expect(
      answerAgentQuestion({ ...scope, answer: "Unknown", expectedPrompt: prompt }),
    ).rejects.toBeInstanceOf(AgentQuestionConflict);
    await expect(
      answerAgentQuestion({
        ...scope,
        answer: "Large",
        expectedPrompt: prompt,
        expectedCanvasRevision: 1,
      }),
    ).rejects.toBeInstanceOf(AgentQuestionConflict);
    const next: AgentQuestionPrompt = { ...prompt, options: ["Wide", "Tall"] };
    await refreshAgentQuestion({
      ...scope,
      expectedPrompt: prompt,
      question: next,
      expectedCanvasRevision: 0,
    });
    await expect(
      answerAgentQuestion({ ...scope, answer: "Large", expectedPrompt: prompt }),
    ).rejects.toBeInstanceOf(AgentQuestionConflict);
    const now = new Date();
    await db.insert(mastraWorkflowSnapshots).values(
      ["agentic-loop", "executionWorkflow"].map((workflowName) => ({
        workflowName,
        runId: scope.runId,
        createdAt: now,
        updatedAt: now,
        snapshot: { status: "suspended" },
      })),
    );
    const workflows = await getMastraQuestionStorage().getStore("workflows");
    expect(
      await workflows!.loadWorkflowSnapshot({ workflowName: "agentic-loop", runId: scope.runId }),
    ).toMatchObject({ status: "suspended" });
    const cancelled = await cancelAgentQuestion(scope);
    expect(await cancelAgentQuestion(scope)).toEqual(cancelled);
    await expect(
      answerAgentQuestion({ ...scope, answer: "Wide", expectedPrompt: next }),
    ).rejects.toBeInstanceOf(AgentQuestionConflict);
    expect(await db.select().from(mastraWorkflowSnapshots)).toHaveLength(0);
  });

  it.each(["answer", "cancel"] as const)(
    "reopens a replaced image with a new ID and accepts %s on the replacement",
    async (action) => {
      const { scope, context } = await createRun();
      const image = { id: "old", label: "Picture", url: "https://cdn.example.com/old.png" };
      const original: Extract<AgentQuestionPrompt, { kind: "image" }> = {
        kind: "image",
        prompt: "Choose",
        candidates: [image],
      };
      const replacement: typeof original = {
        ...original,
        candidates: [{ ...image, id: "new", url: "https://cdn.example.com/new.png" }],
      };
      const start = {
        ...scope,
        toolCallId: "choose",
        context,
        question: original,
        assistantSegments: [],
      };
      const first = await suspendAgentQuestion(start);
      const prior = { ...scope, questionId: first.question.id };
      await answerAgentQuestion({ ...prior, answer: "old", expectedPrompt: original });
      const claim = await withQuestionContinuation(prior, async () => {
        await expect(
          reopenChangedImageQuestion(prior, replacement, context, 1),
        ).rejects.toBeInstanceOf(AgentQuestionConflict);
        return reopenChangedImageQuestion(prior, replacement, context, 0);
      });
      if (!claim.claimed) throw new Error("Expected a claimed continuation");
      const next = claim.result;
      const current = { ...scope, questionId: next.question.id };
      expect(next.assistantMessageId).toBe(first.assistantMessageId);
      expect(next.question).toMatchObject({
        toolCallId: "choose",
        status: "pending",
        question: replacement,
      });
      expect(next.question.id).not.toBe(first.question.id);
      expect(
        (await answerAgentQuestion({ ...prior, answer: "old", expectedPrompt: original })).question,
      ).toMatchObject({ id: first.question.id, status: "answered", answer: "old" });
      expect(await suspendAgentQuestion(start)).toEqual({ ...next, duplicate: true });
      await expect(withQuestionContinuation(prior, async () => 0)).resolves.toEqual({
        claimed: false,
      });
      const newState =
        action === "cancel"
          ? await cancelAgentQuestion(current)
          : await answerAgentQuestion({ ...current, answer: "new", expectedPrompt: replacement });
      expect(newState.assistantSegments).toMatchObject([
        {
          type: "question",
          question: { id: first.question.id, status: "answered", answer: "old" },
        },
        {
          type: "question",
          question: {
            id: next.question.id,
            status: action === "cancel" ? "cancelled" : "answered",
          },
        },
      ]);
      expect(await withQuestionContinuation(prior, async () => 0)).toEqual({ claimed: false });
    },
  );

  it("publishes a fresh checkpoint for the same tool when native execution checks a changed image", async () => {
    const { scope, context } = await createRun();
    const image = { id: "a", label: "Picture", url: "https://cdn.example.com/a.png" };
    const original: Extract<AgentQuestionPrompt, { kind: "image" }> = {
      kind: "image",
      prompt: "Choose",
      candidates: [image],
    };
    const replacement: typeof original = {
      ...original,
      candidates: [{ ...image, id: "b", url: "https://cdn.example.com/b.png" }],
    };
    const input = {
      ...scope,
      context,
      toolCallId: "generate",
      question: original,
      assistantSegments: [],
    };
    const first = await suspendAgentQuestion(input);
    const prior = { ...scope, questionId: first.question.id };
    const accepted = await answerAgentQuestion({ ...prior, answer: "a", expectedPrompt: original });
    await withQuestionContinuation(prior, async (_stored, beginResume) => {
      await beginResume();
      const next = {
        ...input,
        question: replacement,
        assistantSegments: accepted.assistantSegments,
      };
      await expect(suspendAgentQuestion(next)).rejects.toBeInstanceOf(AgentQuestionConflict);
      await expect(
        stageAgentQuestionContext(scope, context, "generate", [], replacement),
      ).rejects.toBeInstanceOf(AgentQuestionConflict);
      await stageAgentQuestionContext(
        scope,
        context,
        "generate",
        accepted.assistantSegments,
        replacement,
      );
      await expect(suspendAgentQuestion({ ...next, question: original })).rejects.toBeInstanceOf(
        AgentQuestionConflict,
      );
      const receipt = await suspendAgentQuestion(next);
      expect(receipt.question.id).not.toBe(first.question.id);
      expect(receipt.assistantMessageId).toBe(first.assistantMessageId);
      const late = await suspendAgentQuestion(input);
      expect(late).toEqual({ ...receipt, duplicate: true });
      const stored = await getAgentQuestion({ ...scope, questionId: receipt.question.id });
      expect(stored?.assistantSegments).toMatchObject([
        { type: "question", question: { id: first.question.id, status: "answered" } },
        { type: "question", question: { id: receipt.question.id, status: "pending" } },
      ]);
      expect(
        await db.select().from(agentEvents).where(eq(agentEvents.type, "question")),
      ).toHaveLength(3);
    });
  });

  it("recovers staged questions, preserves the original message through consecutive suspensions, and fences stale recovery", async () => {
    const { scope, context } = await createRun();
    await stageAgentQuestionContext(scope, context, "one");
    await db
      .update(agentRuns)
      .set({ updatedAt: sql`now() - interval '3 minutes'` })
      .where(eq(agentRuns.id, scope.runId));
    expect(await listOrphanQuestionContexts()).toMatchObject([
      { ...scope, toolCallId: "one", context },
    ]);
    const first = await suspendAgentQuestion({
      ...scope,
      context,
      toolCallId: "one",
      question: prompt,
      assistantSegments: [],
    });
    const answered = await answerAgentQuestion({
      ...scope,
      questionId: first.question.id,
      answer: "Large",
      expectedPrompt: prompt,
    });
    await stageAgentQuestionContext(scope, context, "two", answered.assistantSegments);
    await expect(
      withQuestionContinuation({ ...scope, questionId: first.question.id }, async () => 0),
    ).resolves.toEqual({ claimed: false });
    const second = await suspendAgentQuestion({
      ...scope,
      context,
      toolCallId: "two",
      question: prompt,
      assistantSegments: answered.assistantSegments,
    });
    expect(second.assistantMessageId).toBe(first.assistantMessageId);
    expect(
      (await getAgentQuestion({ ...scope, questionId: second.question.id }))?.assistantSegments,
    ).toHaveLength(2);
    await answerAgentQuestion({
      ...scope,
      questionId: second.question.id,
      answer: "Small",
      expectedPrompt: prompt,
    });
    await expect(
      failAgentRun({ ...scope, expectedStagedToolCallId: "one", message: "expired" }),
    ).resolves.toEqual({ status: "already_finalized" });
    await stageAgentQuestionContext(scope, context, "orphan");
    await expect(
      failAgentRun({
        ...scope,
        expectedStagedToolCallId: "orphan",
        message: "Missing checkpoint",
        retryable: false,
      }),
    ).resolves.toEqual({ status: "failed" });
    expect(await listQuestionContinuations()).toEqual([]);
    expect(await listOrphanQuestionContexts()).toEqual([]);
  });

  it("expires abandoned pending questions after the TTL without cancelling active ones", async () => {
    const { scope, assistantMessageId } = await createQuestion();
    await getMastraQuestionStorage();
    await db.insert(mastraWorkflowSnapshots).values({
      workflowName: "agentic-loop",
      runId: scope.runId,
      snapshot: JSON.stringify({ status: "suspended" }),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Fresh pending question must stay untouched.
    await expect(listStalePendingQuestions()).resolves.toEqual([]);
    await expect(expireStalePendingQuestion(scope)).rejects.toBeInstanceOf(AgentQuestionConflict);
    await recoverAgentQuestions();
    expect((await getAgentQuestion(scope))?.question.status).toBe("pending");

    // Once inactive past 24h, recovery cancels the question, run, message segment, and checkpoint.
    await db
      .update(agentRunQuestions)
      .set({ updatedAt: sql`now() - interval '25 hours'` })
      .where(eq(agentRunQuestions.id, scope.questionId));
    await expect(listStalePendingQuestions()).resolves.toEqual([scope]);

    await recoverAgentQuestions();

    expect((await getAgentQuestion(scope))?.question.status).toBe("cancelled");
    const [run] = await db
      .select({ status: agentRuns.status })
      .from(agentRuns)
      .where(eq(agentRuns.id, scope.runId));
    expect(run.status).toBe("cancelled");
    const [message] = await db
      .select({ content: agentMessages.content })
      .from(agentMessages)
      .where(eq(agentMessages.id, assistantMessageId));
    expect(message.content).toEqual([
      expect.objectContaining({
        type: "question",
        question: expect.objectContaining({ id: scope.questionId, status: "cancelled" }),
      }),
    ]);
    const checkpoints = await db
      .select({ runId: mastraWorkflowSnapshots.runId })
      .from(mastraWorkflowSnapshots)
      .where(eq(mastraWorkflowSnapshots.runId, scope.runId));
    expect(checkpoints).toEqual([]);
    const events = await db
      .select({ type: agentEvents.type, payload: agentEvents.payload })
      .from(agentEvents)
      .where(eq(agentEvents.runId, scope.runId));
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "question",
        payload: expect.objectContaining({
          question: expect.objectContaining({ id: scope.questionId, status: "cancelled" }),
        }),
      }),
    );
    await expect(listStalePendingQuestions()).resolves.toEqual([]);
  });

  it("preserves updatedAt when refreshing a pending question so the 24h TTL still expires", async () => {
    const { scope, context } = await createRun();
    const original: Extract<AgentQuestionPrompt, { kind: "image" }> = {
      kind: "image",
      prompt: "Which image?",
      candidates: [{ id: "img-a", label: "First", url: "https://cdn.example.com/a.png" }],
    };
    const refreshedPrompt: typeof original = {
      ...original,
      candidates: [{ id: "img-b", label: "Second", url: "https://cdn.example.com/b.png" }],
    };
    const { question } = await suspendAgentQuestion({
      ...scope,
      context,
      toolCallId: "ask-refresh-ttl",
      question: original,
      assistantSegments: [],
    });
    const questionScope = { ...scope, questionId: question.id };
    const [aged] = await db
      .update(agentRunQuestions)
      .set({ updatedAt: sql`now() - interval '25 hours'` })
      .where(eq(agentRunQuestions.id, question.id))
      .returning({ updatedAt: agentRunQuestions.updatedAt });

    const refreshed = await refreshAgentQuestion({
      ...questionScope,
      expectedPrompt: original,
      question: refreshedPrompt,
      context,
      expectedCanvasRevision: 0,
    });
    expect(refreshed.question.question).toEqual(refreshedPrompt);
    expect(refreshed.updatedAt.getTime()).toBe(aged.updatedAt.getTime());
    await expect(listStalePendingQuestions()).resolves.toEqual([questionScope]);

    await recoverAgentQuestions();

    expect((await getAgentQuestion(questionScope))?.question.status).toBe("cancelled");
    const [run] = await db
      .select({ status: agentRuns.status })
      .from(agentRuns)
      .where(eq(agentRuns.id, scope.runId));
    expect(run.status).toBe("cancelled");
  });

  it("atomically supersedes pending questions for the same project/user when startAgentRun creates a new run", async () => {
    const { scope, assistantMessageId } = await createQuestion();
    await db.insert(mastraWorkflowSnapshots).values(
      ["agentic-loop", "executionWorkflow"].map((workflowName) => ({
        workflowName,
        runId: scope.runId,
        createdAt: new Date(),
        updatedAt: new Date(),
        snapshot: { status: "suspended" },
      })),
    );
    const realtimeEvents: RealtimeEvent[] = [];
    const unsubscribe = subscribeProjectEvents(scope.projectId, (event) => {
      realtimeEvents.push(event);
    });
    try {
      const nextRun = await startAgentRun({
        projectId: scope.projectId,
        userId: scope.userId,
        model: "test",
        clientSubmissionId: randomUUID(),
        selectedSkillId: null,
        userMessage: { text: "New message", content: [{ type: "text", content: "New message" }] },
      });
      expect(nextRun.duplicate).toBe(false);

      const superseded = await getAgentQuestion(scope);
      expect(superseded?.question.status).toBe("cancelled");
      expect(superseded?.needsContinuation).toBe(false);
      expect(superseded?.runStatus).toBe("cancelled");

      const [priorRun] = await db
        .select({ status: agentRuns.status, acceptsSteering: agentRuns.acceptsSteering })
        .from(agentRuns)
        .where(eq(agentRuns.id, scope.runId));
      expect(priorRun).toEqual({ status: "cancelled", acceptsSteering: false });

      const checkpoints = await db
        .select({ runId: mastraWorkflowSnapshots.runId })
        .from(mastraWorkflowSnapshots)
        .where(eq(mastraWorkflowSnapshots.runId, scope.runId));
      expect(checkpoints).toEqual([]);

      const [message] = await db
        .select({ content: agentMessages.content })
        .from(agentMessages)
        .where(eq(agentMessages.id, assistantMessageId));
      expect(message.content).toEqual([
        expect.objectContaining({
          type: "question",
          question: expect.objectContaining({ id: scope.questionId, status: "cancelled" }),
        }),
      ]);

      const events = await db
        .select({ type: agentEvents.type, payload: agentEvents.payload })
        .from(agentEvents)
        .where(and(eq(agentEvents.runId, scope.runId), eq(agentEvents.type, "question")));
      expect(events).toContainEqual({
        type: "question",
        payload: {
          question: expect.objectContaining({ id: scope.questionId, status: "cancelled" }),
          assistantMessageId,
        },
      });

      expect(realtimeEvents).toEqual([
        {
          kind: "agent_question",
          projectId: scope.projectId,
          runId: scope.runId,
          questionId: scope.questionId,
          status: "cancelled",
        },
      ]);

      await expect(
        answerAgentQuestion({ ...scope, answer: "Large", expectedPrompt: prompt }),
      ).rejects.toBeInstanceOf(AgentQuestionConflict);
    } finally {
      unsubscribe();
    }
  });

  it("does not supersede questions on duplicate submissions, steering, foreign scopes, rate limits, or rolled-back starts", async () => {
    const first = await createQuestion();
    const otherProject = await createTestProject(first.scope.userId);
    const otherUser = await createTestUser();
    const otherUserProject = await createTestProject(otherUser.id);

    const siblingSubmissionId = randomUUID();
    const secondRun = await startAgentRun({
      projectId: otherProject.id,
      userId: first.scope.userId,
      model: "test",
      clientSubmissionId: siblingSubmissionId,
      selectedSkillId: null,
      userMessage: { text: "Other project", content: [{ type: "text", content: "Other project" }] },
    });
    await startAgentRun({
      projectId: otherUserProject.id,
      userId: otherUser.id,
      model: "test",
      selectedSkillId: null,
      userMessage: { text: "Other user", content: [{ type: "text", content: "Other user" }] },
    });
    expect((await getAgentQuestion(first.scope))?.question.status).toBe("pending");

    // Same-run steering and duplicate clientSubmissionId retries must leave pending questions untouched.
    await createAgentSteeringController({
      runId: secondRun.runId,
      projectId: otherProject.id,
      userId: first.scope.userId,
    }).open();
    const steerSubmissionId = randomUUID();
    await acceptAgentSteering({
      runId: secondRun.runId,
      projectId: otherProject.id,
      userId: first.scope.userId,
      clientSubmissionId: steerSubmissionId,
      content: [{ type: "text", content: "Steer" }],
      persistedContent: [{ type: "text", content: "Steer" }],
      message: "Steer",
      referenceImages: [],
      canvasContext: {
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1, h: 1 },
      },
    });
    await expect(
      startAgentRun({
        projectId: otherProject.id,
        userId: first.scope.userId,
        model: "test",
        clientSubmissionId: siblingSubmissionId,
        selectedSkillId: null,
        userMessage: { text: "Retry", content: [{ type: "text", content: "Retry" }] },
      }),
    ).resolves.toMatchObject({ runId: secondRun.runId, duplicate: true });

    // A rolled-back run start must neither cancel the pending question nor emit realtime events.
    const realtimeEvents: RealtimeEvent[] = [];
    const unsubscribe = subscribeProjectEvents(first.scope.projectId, (event) => {
      realtimeEvents.push(event);
    });
    try {
      await expect(
        startAgentRun({
          projectId: first.scope.projectId,
          userId: first.scope.userId,
          model: "test",
          selectedSkillId: null,
          userMessage: { text: "Fail tx", content: [{ type: "text", content: "Fail tx" }] },
          onCreated: async () => {
            throw new Error("abort startAgentRun");
          },
        }),
      ).rejects.toThrow("abort startAgentRun");
      expect((await getAgentQuestion(first.scope))?.question.status).toBe("pending");
      expect(realtimeEvents).toEqual([]);

      // Rate-limited turns must fail before superseding the active pending question.
      await db.execute(sql`insert into agent_runs (user_id, project_id)
        select ${first.scope.userId}, ${first.scope.projectId} from generate_series(1,28)`);
      await expect(
        startAgentRun({
          projectId: first.scope.projectId,
          userId: first.scope.userId,
          model: "test",
          selectedSkillId: null,
          userMessage: {
            text: "Rate limited",
            content: [{ type: "text", content: "Rate limited" }],
          },
        }),
      ).rejects.toThrow("Too many requests");
      expect((await getAgentQuestion(first.scope))?.question.status).toBe("pending");
      expect(realtimeEvents).toEqual([]);
    } finally {
      unsubscribe();
    }
  });

  it("defensively cancels dangling awaiting_input runs without pending question rows and serializes against answerAgentQuestion", async () => {
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    const [danglingRun] = await db
      .insert(agentRuns)
      .values({ userId: user.id, projectId: project.id, status: "awaiting_input", model: "test" })
      .returning({ id: agentRuns.id });

    await startAgentRun({
      projectId: project.id,
      userId: user.id,
      model: "test",
      selectedSkillId: null,
      userMessage: { text: "Recover", content: [{ type: "text", content: "Recover" }] },
    });
    const [updatedDangling] = await db
      .select({ status: agentRuns.status, acceptsSteering: agentRuns.acceptsSteering })
      .from(agentRuns)
      .where(eq(agentRuns.id, danglingRun.id));
    expect(updatedDangling).toEqual({ status: "cancelled", acceptsSteering: false });

    // Racing startAgentRun against answerAgentQuestion serializes cleanly under lockAgentChatQuota.
    const pending = await createQuestion();
    const [answerOutcome, startOutcome] = await Promise.allSettled([
      answerAgentQuestion({ ...pending.scope, answer: "Large", expectedPrompt: prompt }),
      startAgentRun({
        projectId: pending.scope.projectId,
        userId: pending.scope.userId,
        model: "test",
        selectedSkillId: null,
        userMessage: { text: "Race", content: [{ type: "text", content: "Race" }] },
      }),
    ]);
    expect(startOutcome.status).toBe("fulfilled");
    const finalQuestion = await getAgentQuestion(pending.scope);
    if (answerOutcome.status === "fulfilled") {
      expect(finalQuestion?.question.status).toBe("answered");
      expect(finalQuestion?.runStatus).toBe("running");
    } else {
      expect(answerOutcome.reason).toBeInstanceOf(AgentQuestionConflict);
      expect(finalQuestion?.question.status).toBe("cancelled");
      expect(finalQuestion?.runStatus).toBe("cancelled");
    }
  });
});
