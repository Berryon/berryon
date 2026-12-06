import "./output-review.test-support";
import { randomUUID } from "node:crypto";
import { agentQuestionReceiptSchema, createScriptActionSchema } from "@repo/shared";
import { and, asc, eq, sql } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import {
  agentEvents,
  agentRunQuestions,
  agentRuns,
  agentSteps,
  generationTasks,
} from "../../db/schema";
import { grantGenerationClearance } from "../../lib/generation-clearance-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import {
  acceptWithoutResuming,
  batchedQuestions,
  claimDelivery,
  createScriptedModel,
  emptyCanvas,
  expectQueuedDecomposition,
  getAssistant,
  getQuestion,
  imageCandidate,
  imageCanvas,
  imageIds,
  type ModelResponder,
  type ModelToolCall,
  owner,
  parseQuestionResponse,
  pendingQuestion,
  post,
  projectGenerationTasks,
  projectImageUrls,
  questionScope,
  readEvents,
  saveCanvas,
  startImageChat,
  startImageQuestion,
} from "./agent-question-journey.test-helpers";
import * as questionPersistence from "./agent-question-persistence";
import { parseSSE } from "./chat-message-segments.test-helpers";
import agentRoute from "./index";
import { recoverAgentQuestions } from "./question-continuation";

const { makeModel, submitGeneration } = vi.hoisted(() => ({
  makeModel: vi.fn(),
  submitGeneration: vi.fn(),
}));

vi.mock("../../lib/agent-model/mastra-model", async (original) => ({
  ...(await original<typeof import("../../lib/agent-model/mastra-model")>()),
  createMastraModel: makeModel,
}));

vi.mock("../../lib/mock-session", async (original) => ({
  ...(await original<typeof import("../../lib/mock-session")>()),
  getSessionOrMock: async (c: Context) => {
    const id = c.req.header("x-fixture-user");
    return id ? { user: { id }, session: { id: `${id}-session` } } : null;
  },
}));

vi.mock("../../lib/r2", async (original) => ({
  ...(await original<typeof import("../../lib/r2")>()),
  uploadAgentLogJson: vi.fn(async ({ key }: { key: string }) => ({ key, size: 0 })),
}));

vi.mock("../../lib/generation-task-service", async (original) => ({
  ...(await original<typeof import("../../lib/generation-task-service")>()),
  submitGenerationTask: submitGeneration,
}));

const visitor = "question-journey-visitor";
function createApp() {
  const app = new Hono();
  app.use("*", servicesMiddleware(createMockServices()));
  return app.route("/api/agent", agentRoute);
}

function stubModel(respond: ModelResponder) {
  const model = createScriptedModel(respond);
  makeModel.mockReturnValue({
    model,
    identity: {
      provider: "deepseek",
      protocol: "openai-chat-completions",
      model: "question-fixture",
    },
  });
  return model;
}

const guessedEdit: ModelToolCall = {
  id: "image-edit",
  name: "generate_image",
  input: {
    prompt: "Convert the source image to black and white. Preserve its composition.",
    referenceIds: imageIds,
    artifactIntent: "Black-and-white edit of the selected image",
  },
};

function persistGenerationFixture(projectId: string) {
  submitGeneration.mockImplementation(async (input, options) => {
    const [task] = await db
      .insert(generationTasks)
      .values({
        projectId,
        userId: owner,
        type: "image_generate",
        source: "agent",
        provider: "fixture",
        providerModel: "fixture",
        requestPayload: { operation: "generate", payload: input.request, metadata: input.metadata },
        idempotencyKey: options.idempotencyKey,
      })
      .returning({ id: generationTasks.id, status: generationTasks.status });
    return task;
  });
}

describe("Agent question journey", () => {
  let projectId: string;

  beforeEach(async () => {
    makeModel.mockReset();
    submitGeneration.mockReset();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("Unexpected network call in Agent fixture");
      }),
    );
    await createTestUser({ id: owner });
    await grantGenerationClearance({ userId: owner, sessionId: `${owner}-session` });
    projectId = (await createTestProject(owner)).id;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(["拆成可编辑图层", "按网格切成多张图"])(
    "clarifies an ambiguous split and handles %s",
    async (mode) => {
      const actual = await vi.importActual<typeof import("../../lib/generation-task-service")>(
        "../../lib/generation-task-service",
      );
      submitGeneration.mockImplementation(actual.submitGenerationTask);
      const split = (id: string) => ({
        id,
        name: "decompose_image",
        input: {},
      });
      const model = stubModel((step, prompt) => {
        if (step === 0) return split("choose-mode");
        expect(step).toBe(1);
        expect(prompt).toContain("拆成可编辑图层");
        expect(prompt).toContain("Use the user's chosen split mode in a fresh tool call.");
        return [split("choose-image"), split("duplicate-split")];
      });
      const canvasContext = imageCanvas();
      await saveCanvas(projectId, canvasContext);
      const app = createApp();
      const first = pendingQuestion(
        await readEvents(
          await post(app, "chat", {
            agentEngine: "mastra",
            projectId,
            canvasContext,
            message: "帮我拆图",
          }),
        ),
        "single",
      );
      expect(first.question.question).toMatchObject({
        options: ["拆成可编辑图层", "按网格切成多张图"],
      });
      const firstScope = questionScope(projectId, first);
      expect(first.question.toolCallId).toBe("choose-mode");
      expect(await projectGenerationTasks(projectId)).toEqual([]);
      const afterMode = await readEvents(
        await post(createApp(), "questions/answer", {
          ...firstScope,
          canvasContext,
          answer: mode,
        }),
      );
      expect(submitGeneration).not.toHaveBeenCalled();
      if (mode === "按网格切成多张图") {
        expect(afterMode).toContainEqual({
          event: "message_delta",
          data: { text: expect.stringContaining("快速拆分") },
        });
        expect(afterMode.some(({ event }) => event === "action")).toBe(false);
        expect(afterMode).toContainEqual({
          event: "done",
          data: expect.objectContaining({ runId: firstScope.runId, status: "completed" }),
        });
        expect(model.doStreamCalls).toHaveLength(1);
        expect(await projectGenerationTasks(projectId)).toEqual([]);
        return;
      }
      const second = pendingQuestion(afterMode, "image");
      expect(second).toMatchObject({
        assistantMessageId: first.assistantMessageId,
        question: { runId: firstScope.runId, toolCallId: "choose-image" },
      });
      expect(second.question.question).toMatchObject({
        candidates: [expect.anything(), expect.anything()],
      });
      const scope = questionScope(projectId, second);
      const revision = imageCandidate(second, imageIds[1]);
      const request = { ...scope, canvasContext, answer: revision.id };
      const events = await readEvents(await post(createApp(), "questions/answer", request));
      const submissions = events.filter(
        ({ event, data }) => event === "action" && data._type === "generation_task_submitted",
      );
      expect(submissions.map(({ data }) => data)).toMatchObject([
        { operation: "decompose", sourceShapeId: imageIds[1], status: "queued" },
      ]);
      expect(events).toContainEqual({
        event: "done",
        data: expect.objectContaining({ runId: scope.runId, status: "completed" }),
      });
      const replay = await post(createApp(), "questions/answer", request);
      expect(await parseQuestionResponse(replay)).toEqual(await getQuestion(createApp(), scope));
      expect(submitGeneration.mock.calls.map(([input]) => input.type)).toEqual(["image_decompose"]);
      expect(model.doStreamCalls).toHaveLength(2);
      await expectQueuedDecomposition(scope, submissions[0]?.data.taskId, "choose-image", revision);
    },
  );

  it.each([false, true])(
    "serializes two questions from one native model step (paid sibling: %s)",
    async (hasPaidSibling) => {
      const { format, theme, authorized, respond } = batchedQuestions(hasPaidSibling);
      const model = stubModel(respond);
      persistGenerationFixture(projectId);
      const initial = await readEvents(
        await post(createApp(), "chat", {
          agentEngine: "mastra",
          projectId,
          canvasContext: emptyCanvas,
          message: hasPaidSibling
            ? "Create a new image after asking for format and theme."
            : "Suggest a title after asking for format and theme.",
        }),
      );
      const first = pendingQuestion(initial, "single");
      const firstScope = questionScope(projectId, first);
      expect(await getQuestion(createApp(), firstScope)).toEqual(first);
      expect(first.question.toolCallId).toBe(format.id);
      const followUp = await readEvents(
        await post(createApp(), "questions/answer", {
          ...firstScope,
          answer: "Postcard",
          canvasContext: emptyCanvas,
        }),
      );
      const second = pendingQuestion(followUp, "text");
      const secondScope = questionScope(projectId, second);
      expect(second).toMatchObject({
        assistantMessageId: first.assistantMessageId,
        question: { runId: firstScope.runId, toolCallId: theme.id },
      });
      expect(second.question.id).not.toBe(first.question.id);
      expect(await getQuestion(createApp(), secondScope)).toEqual(second);
      expect(model.doStreamCalls).toHaveLength(1);
      expect(submitGeneration).not.toHaveBeenCalled();
      expect(await projectGenerationTasks(projectId)).toEqual([]);

      const answer = { ...secondScope, answer: "Evening Orchard", canvasContext: emptyCanvas };
      const events = await readEvents(await post(createApp(), "questions/answer", answer));
      expect(
        events.some(({ event, data }) => event === "done" && data.runId === firstScope.runId),
      ).toBe(true);
      expect(
        events.some(
          ({ event, data }) =>
            event === "question" &&
            agentQuestionReceiptSchema.parse(data).question.status === "pending",
        ),
      ).toBe(false);
      const duplicate = await post(createApp(), "questions/answer", answer);
      expect(await parseQuestionResponse(duplicate)).toEqual(
        await getQuestion(createApp(), secondScope),
      );
      const assistant = await getAssistant(createApp(), projectId);
      expect(assistant).toMatchObject({
        id: first.assistantMessageId,
        run: { runId: firstScope.runId, status: "completed" },
      });
      expect(
        assistant.content
          .filter((segment) => segment.type === "question")
          .map(({ question }) => [question.toolCallId, question.answer]),
      ).toEqual([
        [format.id, "Postcard"],
        [theme.id, "Evening Orchard"],
      ]);
      expect(model.doStreamCalls).toHaveLength(2);
      if (hasPaidSibling) {
        expect(submitGeneration).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({
            metadata: expect.objectContaining({ displayPrompt: authorized.input.prompt }),
          }),
          {
            idempotencyKey: `agent:${firstScope.runId}:${authorized.id}`,
            // The user's own words are reviewed alongside the Agent-written prompt.
            intentText: expect.any(String),
          },
        );
        expect(submitGeneration.mock.calls[0][0].request.prompt.split("\n\n")).toEqual([
          authorized.input.prompt,
          "Treat the preceding description as visual direction only. Preserve requested existing reference lettering. Add no new lettering.",
        ]);
      } else expect(submitGeneration).not.toHaveBeenCalled();
    },
  );

  it("persists an ambiguous edit, accepts one competing answer and submits once with the chosen resource", async () => {
    const model = stubModel(() => guessedEdit);
    persistGenerationFixture(projectId);
    const { receipt, scope, canvasContext } = await startImageQuestion(createApp(), projectId);
    const candidates = imageIds.map((shapeId) => imageCandidate(receipt, shapeId));
    expect(candidates.map(({ url }) => url)).toEqual(projectImageUrls.slice(0, 2));
    expect(submitGeneration).not.toHaveBeenCalled();
    expect(await projectGenerationTasks(projectId)).toEqual([]);

    const refreshedApp = createApp();
    expect(await getQuestion(refreshedApp, scope)).toEqual(receipt);
    expect(await getAssistant(refreshedApp, projectId)).toMatchObject({
      id: receipt.assistantMessageId,
      run: { runId: scope.runId, status: "awaiting_input" },
      content: expect.arrayContaining([{ type: "question", question: receipt.question }]),
    });
    expect(model.doStreamCalls).toHaveLength(1);

    const replies = await Promise.all(
      candidates.map(async ({ id }) => {
        const response = await post(createApp(), "questions/answer", {
          ...scope,
          canvasContext,
          answer: id,
        });
        return { status: response.status, body: await response.text() };
      }),
    );
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
    const winningIndex = replies.findIndex(({ status }) => status === 200);
    const answer = candidates[winningIndex].id;
    const events = parseSSE(replies[winningIndex].body);
    expect(events.filter(({ event }) => event === "error")).toEqual([]);
    expect(
      events.filter(
        ({ event, data }) => event === "action" && data._type === "generation_task_submitted",
      ),
    ).toHaveLength(1);
    expect(submitGeneration).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        request: expect.objectContaining({ referenceImages: [projectImageUrls[winningIndex]] }),
      }),
      expect.objectContaining({
        idempotencyKey: `agent:${scope.runId}:${receipt.question.toolCallId}`,
      }),
    );
    expect(await projectGenerationTasks(projectId)).toHaveLength(1);
    const duplicate = await post(refreshedApp, "questions/answer", {
      ...scope,
      canvasContext,
      answer,
    });
    expect(duplicate.status).toBe(200);
    const answered = await getQuestion(refreshedApp, scope);
    expect(answered.question).toMatchObject({ status: "answered", answer });
    expect(await parseQuestionResponse(duplicate)).toEqual(answered);
    expect(await getAssistant(refreshedApp, projectId)).toMatchObject({
      id: receipt.assistantMessageId,
      run: { runId: scope.runId, status: "completed" },
      content: expect.arrayContaining([
        { type: "question", question: answered.question },
        expect.objectContaining({ type: "generation_task" }),
      ]),
    });
    expect(
      await db.select().from(agentRuns).where(eq(agentRuns.projectId, projectId)),
    ).toHaveLength(1);
    expect(submitGeneration).toHaveBeenCalledTimes(1);
  });

  it.each([
    "reissues only the rejected sibling",
    "repeats the answered edit before the sibling",
  ] as const)(
    "repairs a schema-rejected sibling after the answered edit without re-asking (%s)",
    async (scenario) => {
      const sibling = {
        prompt: "Black-and-white poster pasted on a concrete wall.",
        referenceIds: [imageIds[0]],
        artifactIntent: "Wall-pasted black-and-white version",
      };
      const answeredEdit = {
        ...guessedEdit,
        input: { ...guessedEdit.input, artifactIntent: "Flat studio-lit black-and-white print" },
      };
      const model = stubModel((step) => {
        if (step === 0)
          return [
            // The strict schema rejects the extra key before the business tool runs.
            { id: "sibling", name: "generate_image", input: { ...sibling, prompt_note: "wall" } },
            answeredEdit,
          ];
        if (step === 1)
          return scenario === "repeats the answered edit before the sibling"
            ? [
                {
                  id: "edit-repeat",
                  name: "generate_image",
                  input: {
                    ...answeredEdit.input,
                    prompt: "Convert the source poster to flat black and white print.",
                  },
                },
                { id: "sibling-retry", name: "generate_image", input: sibling },
              ]
            : { id: "sibling-retry", name: "generate_image", input: sibling };
        return "Both versions are queued.";
      });
      persistGenerationFixture(projectId);
      const { receipt, scope, canvasContext } = await startImageQuestion(createApp(), projectId);
      expect(receipt.question.toolCallId).toBe(answeredEdit.id);
      expect(submitGeneration).not.toHaveBeenCalled();

      const response = await post(createApp(), "questions/answer", {
        ...scope,
        canvasContext,
        answer: imageCandidate(receipt, imageIds[0]).id,
      });
      expect(response.status).toBe(200);
      const events = await readEvents(response);
      expect(events.filter(({ event }) => event === "error")).toEqual([]);
      // Neither the repeated edit nor the repaired sibling should re-ask the same image question.
      expect(
        events.filter(
          ({ event, data }) =>
            event === "question" &&
            agentQuestionReceiptSchema.safeParse(data).data?.question.status === "pending",
        ),
      ).toEqual([]);
      expect(model.doStreamCalls).toHaveLength(2);
      const repairPrompt = JSON.stringify(model.doStreamCalls[1]?.prompt);
      expect(repairPrompt).toContain("prompt_note");
      expect(repairPrompt).toContain("Sibling repair step (server-owned):");
      expect(submitGeneration.mock.calls.map(([, options]) => options.idempotencyKey)).toEqual([
        `agent:${scope.runId}:${answeredEdit.id}`,
        `agent:${scope.runId}:sibling-retry`,
      ]);
      const [run] = await db
        .select({ status: agentRuns.status })
        .from(agentRuns)
        .where(eq(agentRuns.id, scope.runId));
      expect(run.status).toBe("completed");
      const rejected = await db
        .select({ payload: agentEvents.payload })
        .from(agentEvents)
        .where(
          and(
            eq(agentEvents.runId, scope.runId),
            eq(agentEvents.type, "tool_status"),
            sql`${agentEvents.payload}->>'toolCallId' = 'sibling'`,
          ),
        );
      expect(rejected).toContainEqual({
        payload: expect.objectContaining({
          status: "error",
          errorCode: "MODEL_TOOL_INPUT_INVALID",
        }),
      });
    },
  );

  it("refuses a foreign project and refreshes an image that was replaced while waiting", async () => {
    stubModel(() => guessedEdit);
    const app = createApp();
    const { receipt, scope, canvasContext } = await startImageQuestion(app, projectId);
    const original = imageCandidate(receipt, imageIds[0]);
    await createTestUser({ id: visitor });
    const anotherProject = await createTestProject(owner);
    for (const path of ["questions/get", "questions/answer", "questions/cancel"]) {
      const response = await post(
        app,
        path,
        { ...scope, answer: original.id, canvasContext },
        visitor,
      );
      expect(response.status).toBe(403);
      const wrongProject = await post(app, path, {
        ...scope,
        projectId: anotherProject.id,
        answer: original.id,
        canvasContext,
      });
      expect(wrongProject.status).toBe(404);
    }

    const updatedCanvas = imageCanvas([projectImageUrls[2], projectImageUrls[1]]);
    await saveCanvas(projectId, updatedCanvas);
    const stale = await post(app, "questions/answer", {
      ...scope,
      answer: original.id,
      canvasContext,
    });
    expect(stale.status).toBe(409);
    const refreshed = await getQuestion(app, scope);
    expect(refreshed).toMatchObject({
      assistantMessageId: receipt.assistantMessageId,
      question: { id: scope.questionId, status: "pending" },
    });
    const replacement = imageCandidate(refreshed, imageIds[0]);
    expect(replacement.url).toBe(projectImageUrls[2]);
    expect(replacement.id).not.toBe(original.id);
    expect(await getAssistant(app, projectId)).toMatchObject({
      id: receipt.assistantMessageId,
      run: { runId: scope.runId, status: "awaiting_input" },
      content: expect.arrayContaining([{ type: "question", question: refreshed.question }]),
    });
    const cancelled = await post(app, "questions/cancel", scope);
    expect(cancelled.status).toBe(200);
    expect(await getQuestion(app, scope)).toMatchObject({ question: { status: "cancelled" } });
    expect(submitGeneration).not.toHaveBeenCalled();
  });

  it("carries a text answer into a second question on the same run and lets the user cancel it", async () => {
    const model = stubModel((step, prompt) => {
      if (step === 0)
        return {
          id: "question-text",
          name: "ask_user",
          input: { kind: "text", prompt: "What name should the draft use?" },
        };
      expect(step).toBe(1);
      expect(prompt).toContain("Night Orchard");
      return {
        id: "question-finish",
        name: "ask_user",
        input: { kind: "single", prompt: "Which finish?", options: ["Matte", "Gloss"] },
      };
    });
    const app = createApp();
    const first = pendingQuestion(
      await readEvents(
        await post(app, "chat", {
          agentEngine: "mastra",
          projectId,
          message: "Prepare a short product description for the proposed label.",
          canvasContext: emptyCanvas,
        }),
      ),
      "text",
    );
    const firstScope = questionScope(projectId, first);
    const second = pendingQuestion(
      await readEvents(
        await post(app, "questions/answer", {
          ...firstScope,
          answer: "Night Orchard",
          canvasContext: emptyCanvas,
        }),
      ),
      "single",
    );
    const secondScope = questionScope(projectId, second);
    expect(second.question.runId).toBe(first.question.runId);
    expect(second.assistantMessageId).toBe(first.assistantMessageId);
    expect(second.question.id).not.toBe(first.question.id);
    expect(await getQuestion(app, firstScope)).toMatchObject({
      question: { status: "answered", answer: "Night Orchard" },
    });
    for (const [scope, answer, status] of [
      [firstScope, "Changed label", 409],
      [secondScope, "Satin", 400],
    ] as const) {
      const invalid = await post(app, "questions/answer", {
        ...scope,
        answer,
        canvasContext: emptyCanvas,
      });
      expect(invalid.status).toBe(status);
    }
    expect(await getQuestion(app, secondScope)).toEqual(second);
    const cancelled = await post(app, "questions/cancel", secondScope);
    expect(cancelled.status).toBe(200);
    const last = await getQuestion(app, secondScope);
    expect(last.question.status).toBe("cancelled");
    expect(await getAssistant(app, projectId)).toMatchObject({
      id: first.assistantMessageId,
      run: { runId: first.question.runId, status: "cancelled" },
      content: expect.arrayContaining([
        {
          type: "question",
          question: { ...first.question, status: "answered", answer: "Night Orchard" },
        },
        { type: "question", question: last.question },
      ]),
    });
    const steps = await db
      .select({ index: agentSteps.turnIndex })
      .from(agentSteps)
      .where(eq(agentSteps.runId, first.question.runId))
      .orderBy(asc(agentSteps.turnIndex));
    // A suspended SDK iteration completes when answered. Cancelled questions are retained as events.
    expect(steps.map(({ index }) => index)).toEqual([0]);
    const questionEvents = await db
      .select({ payload: agentEvents.payload })
      .from(agentEvents)
      .where(and(eq(agentEvents.runId, secondScope.runId), eq(agentEvents.type, "question")))
      .orderBy(asc(agentEvents.sequence));
    expect(
      questionEvents.map(({ payload }) => {
        const { question } = agentQuestionReceiptSchema.parse(payload);
        return [question.id, question.status];
      }),
    ).toEqual([
      [firstScope.questionId, "pending"],
      [firstScope.questionId, "answered"],
      [secondScope.questionId, "pending"],
      [secondScope.questionId, "cancelled"],
    ]);
    expect(model.doStreamCalls).toHaveLength(2);
    expect(submitGeneration).not.toHaveBeenCalled();
  });

  it("recovers staged registration and continues an accepted answer that never entered the SDK", async () => {
    const model = stubModel(() => guessedEdit);
    persistGenerationFixture(projectId);
    const app = createApp();
    const interrupted = vi
      .spyOn(questionPersistence, "suspendAgentQuestion")
      .mockRejectedValueOnce(new Error("Fixture interruption after saving the SDK checkpoint"));
    const { response } = await startImageChat(app, projectId);
    expect(response.status).toBe(200);
    expect(parseSSE(await response.text()).some(({ event }) => event === "question")).toBe(false);
    expect(interrupted).toHaveBeenCalledTimes(1);
    interrupted.mockRestore();
    const runId = response.headers.get("X-Agent-Run-Id");
    if (!runId) throw new Error("Missing interrupted run ID");
    const [orphan] = await db.select().from(agentRuns).where(eq(agentRuns.id, runId));
    expect(orphan).toMatchObject({
      status: "running",
      assistantMessageId: null,
      stagedQuestion: { toolCallId: guessedEdit.id },
    });
    await db
      .update(agentRuns)
      .set({ updatedAt: sql`now() - interval '3 minutes'` })
      .where(eq(agentRuns.id, runId));
    await recoverAgentQuestions();
    const assistant = await getAssistant(app, projectId);
    const segment = assistant.content.find((segment) => segment.type === "question");
    if (!segment) throw new Error("Recovery did not register the staged question");
    const scope = { projectId, runId, questionId: segment.question.id };
    const recovered = await getQuestion(app, scope);
    expect(recovered).toMatchObject({
      assistantMessageId: assistant.id,
      question: { runId, status: "pending" },
    });
    const answer = imageCandidate(recovered, imageIds[0]).id;
    await acceptWithoutResuming(scope, answer);
    expect(submitGeneration).not.toHaveBeenCalled();
    expect(model.doStreamCalls).toHaveLength(1);

    const events = await readEvents(await post(createApp(), "questions/continue", scope));
    expect(events.some(({ event, data }) => event === "done" && data.runId === runId)).toBe(true);
    expect(submitGeneration).toHaveBeenCalledTimes(1);
    expect(await getAssistant(app, projectId)).toMatchObject({
      id: assistant.id,
      run: { runId, status: "completed" },
    });
  });

  it("reopens a new question when the accepted image changes before the SDK starts", async () => {
    const model = stubModel(() => guessedEdit);
    persistGenerationFixture(projectId);
    const app = createApp();
    const { receipt, scope } = await startImageQuestion(app, projectId);
    const original = imageCandidate(receipt, imageIds[0]);
    await acceptWithoutResuming(scope, original.id);
    const updatedCanvas = imageCanvas([projectImageUrls[2], projectImageUrls[1]]);
    await saveCanvas(projectId, updatedCanvas);

    const reopened = pendingQuestion(
      await readEvents(await post(app, "questions/continue", scope)),
      "image",
    );
    const replacement = imageCandidate(reopened, imageIds[0]);
    expect(reopened.assistantMessageId).toBe(receipt.assistantMessageId);
    expect(reopened.question.runId).toBe(scope.runId);
    expect(reopened.question.id).not.toBe(scope.questionId);
    expect(reopened.question.toolCallId).toBe(receipt.question.toolCallId);
    expect(replacement.id).not.toBe(original.id);
    expect(replacement.url).toBe(projectImageUrls[2]);
    expect(submitGeneration).not.toHaveBeenCalled();
    expect(model.doStreamCalls).toHaveLength(1);
    expect(await getQuestion(app, questionScope(projectId, reopened))).toEqual(reopened);

    const newScope = questionScope(projectId, reopened);
    const events = await readEvents(
      await post(app, "questions/answer", {
        ...newScope,
        canvasContext: updatedCanvas,
        answer: replacement.id,
      }),
    );
    expect(events.some(({ event, data }) => event === "done" && data.runId === scope.runId)).toBe(
      true,
    );
    expect(submitGeneration).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        request: expect.objectContaining({ referenceImages: [replacement.url] }),
      }),
      {
        idempotencyKey: `agent:${scope.runId}:${receipt.question.toolCallId}`,
        intentText: expect.any(String),
      },
    );
  });

  it("reattaches a submitted task after interruption without calling the model or submitting it again", async () => {
    stubModel(() => guessedEdit);
    const app = createApp();
    const { receipt, scope } = await startImageQuestion(app, projectId);
    const candidate = imageCandidate(receipt, imageIds[0]);
    const accepted = await acceptWithoutResuming(scope, candidate.id);
    // Reproduce the durable state after the SDK began and the paid task was accepted.
    await db
      .update(agentRunQuestions)
      .set({ attempts: 1, updatedAt: sql`now() - interval '1 minute'` })
      .where(eq(agentRunQuestions.id, scope.questionId));
    const [task] = await db
      .insert(generationTasks)
      .values({
        projectId,
        userId: owner,
        type: "image_generate",
        source: "agent",
        provider: "fixture",
        providerModel: "fixture",
        requestPayload: {
          operation: "generate",
          payload: { prompt: "Fixture edit", model: "gpt-image-2" },
          metadata: {
            agent: {
              runId: scope.runId,
              toolCallId: receipt.question.toolCallId,
              toolName: "generate_image",
            },
          },
        },
        idempotencyKey: `agent:${scope.runId}:${receipt.question.toolCallId}`,
      })
      .returning({ id: generationTasks.id });
    makeModel.mockClear();
    await recoverAgentQuestions();
    const history = await getAssistant(app, projectId);
    expect(history).toMatchObject({
      id: receipt.assistantMessageId,
      run: { runId: scope.runId, status: "failed" },
      content: expect.arrayContaining([
        { type: "question", question: accepted.question },
        expect.objectContaining({
          type: "error",
          code: "AGENT_QUESTION_RESUME_INTERRUPTED",
          retryable: false,
        }),
      ]),
    });
    expect(history.content.filter((segment) => segment.type === "generation_task")).toMatchObject([
      { taskId: task.id, status: "queued" },
    ]);
    const replay = await post(app, "questions/continue", scope);
    expect(replay.status).toBe(200);
    expect(await parseQuestionResponse(replay)).toEqual(await getQuestion(app, scope));
    expect(makeModel).not.toHaveBeenCalled();
    expect(submitGeneration).not.toHaveBeenCalled();
    expect(
      await db
        .select({ id: generationTasks.id })
        .from(generationTasks)
        .where(eq(generationTasks.projectId, projectId)),
    ).toEqual([task]);
  });

  it("delivers a canvas action to one tab after the answer SSE disconnects and completes on ACK", async () => {
    const model = stubModel((step) => {
      if (step === 0)
        return {
          id: "ask-note",
          name: "ask_user",
          input: { kind: "text", prompt: "What should the note say?" },
        };
      expect(step).toBe(1);
      return {
        id: "create-note",
        name: "create_script",
        input: {
          title: "Fixture note",
          content: "One verification line",
          position: { x: 8, y: 8 },
        },
      };
    });
    const app = createApp();
    const chat = await app.request("/api/agent/chat", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-fixture-user": owner,
        "X-Agent-Canvas-Action-Ack": "wait",
      },
      body: JSON.stringify({
        agentEngine: "mastra",
        projectId,
        canvasContext: emptyCanvas,
        message: "Create a short text note on the canvas. Ask me what it should say.",
      }),
    });
    const first = pendingQuestion(await readEvents(chat), "text");
    const scope = questionScope(projectId, first);
    const resume = await post(app, "questions/answer", {
      ...scope,
      answer: "One verification line",
      canvasContext: emptyCanvas,
    });
    expect(resume.status).toBe(200);
    const reader = resume.body?.getReader();
    if (!reader) throw new Error("Missing continuation stream");
    try {
      const { value } = await reader.read();
      expect(parseSSE(new TextDecoder().decode(value))).toMatchObject([
        { event: "question", data: { question: { id: scope.questionId, status: "answered" } } },
      ]);
    } finally {
      await reader.cancel();
    }

    const reloaded = createApp();
    const { id } = await vi.waitFor(async () => {
      const response = await post(reloaded, "questions/get", scope);
      const { data } = (await response.json()) as {
        data: { clientDeliveries: Array<{ id: string }> };
      };
      expect(data.clientDeliveries).toEqual([{ ...scope, id: expect.any(String) }]);
      return data.clientDeliveries[0];
    });
    const deliveries = await Promise.all(
      [randomUUID(), randomUUID()].map((claimId) => claimDelivery(reloaded, scope, id, claimId)),
    );
    expect(deliveries.filter((delivery) => delivery === null)).toHaveLength(1);
    const delivery = deliveries.find((delivery) => delivery !== null);
    expect(delivery?.event).toBe("action");
    if (!delivery) throw new Error("Neither tab received the claimed action");
    const action = createScriptActionSchema.parse(JSON.parse(delivery.data));
    expect(action).toMatchObject({
      projectId,
      runId: scope.runId,
      toolCallId: "create-note",
      content: "One verification line",
    });
    const ack = await post(reloaded, "actions/ack", {
      projectId,
      runId: scope.runId,
      toolCallId: action.toolCallId,
      success: true,
      canvasChange: { action: "create", shapeIds: [action.shapeId] },
    });
    expect(ack.status).toBe(200);
    expect(await ack.json()).toMatchObject({ data: { status: "success" } });
    await vi.waitFor(async () => {
      expect(await getAssistant(reloaded, projectId)).toMatchObject({
        id: first.assistantMessageId,
        run: { runId: scope.runId, status: "completed" },
      });
    });
    expect(model.doStreamCalls).toHaveLength(2);
    expect(submitGeneration).not.toHaveBeenCalled();
  });
});
