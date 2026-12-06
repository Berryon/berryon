import { randomUUID } from "node:crypto";
import { quoteFixedOperationCredits } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { creditRecords, generationDispatchOutbox, generationTasks, user } from "../../db/schema";
import { env } from "../../env";
import { grantGenerationClearance } from "../../lib/generation-clearance-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import {
  createScriptedModel,
  getQuestion,
  imageCanvas,
  imageIds,
  type ModelResponder,
  owner,
  parseQuestionResponse,
  pendingQuestion,
  post,
  projectGenerationTasks,
  projectImageUrls,
  questionScope,
  readEvents,
  saveCanvas,
} from "./agent-question-journey.test-helpers";
import { startAgentRun } from "./agent-run-persistence";
import agentRoute from "./index";
import * as outputReview from "./output-review";

const { makeModel } = vi.hoisted(() => ({ makeModel: vi.fn() }));

vi.mock("../../lib/agent-model/mastra-model", async (original) => ({
  ...(await original<typeof import("../../lib/agent-model/mastra-model")>()),
  createMastraModel: makeModel,
}));

vi.mock("../../lib/mock-session", async (original) => ({
  ...(await original<typeof import("../../lib/mock-session")>()),
  getSessionOrMock: async () => ({ user: { id: owner }, session: { id: `${owner}-session` } }),
}));

vi.mock("../../lib/r2", async (original) => ({
  ...(await original<typeof import("../../lib/r2")>()),
  uploadAgentLogJson: vi.fn(async ({ key }: { key: string }) => ({ key, size: 0 })),
}));

const credits = quoteFixedOperationCredits("image-bria-delayer").finalCredits;
const initialBalance = 400;
const directRequest =
  "Use Bria AD Delayer to split this poster into layers so I can edit the text.";
const followUpRequest = "Why not try Bria AD Delayer to get editable text from the label sample?";
const apply = "Use Bria to extract editable text layers";
const keep = "Keep the current result";
const sourceShapeId = imageIds[0];
const sourceImage = projectImageUrls[0];
const canvasContext = { ...imageCanvas(), selectedShapeIds: [sourceShapeId] };

function createApp(falAvailable = true) {
  const services = createMockServices();
  services.aiService.setProviderConfigured("fal", falAvailable);
  return new Hono().use("*", servicesMiddleware(services)).route("/api/agent", agentRoute);
}

function stubModel(respond: ModelResponder) {
  const model = createScriptedModel(respond);
  Object.defineProperty(model, "supportedUrls", { value: { "image/*": [/^https:\/\//] } });
  makeModel.mockReturnValue({
    model,
    identity: { provider: "deepseek", protocol: "openai-chat-completions", model: "bria-fixture" },
  });
  return model;
}

function split(
  id: string,
  input: Record<string, unknown> = { referenceId: sourceShapeId, mode: "editable_text" },
) {
  return { id, name: "decompose_image", input };
}

async function chat(
  app: ReturnType<typeof createApp>,
  projectId: string,
  message: string,
  context = canvasContext,
) {
  return readEvents(
    await post(app, "chat", { agentEngine: "mastra", projectId, message, canvasContext: context }),
  );
}

async function seedPriorResult(projectId: string) {
  const [task] = await db
    .insert(generationTasks)
    .values({
      projectId,
      userId: owner,
      source: "ui",
      type: "image_generate",
      provider: "apimart",
      providerModel: "seedream-5-pro",
      status: "succeeded",
      requestPayload: {
        operation: "decompose",
        payload: { imageUrl: sourceImage, model: "seedream-5-pro" },
      },
      results: [{ mediaId: randomUUID(), mediaType: "image", url: projectImageUrls[1] }],
    })
    .returning({ id: generationTasks.id });
  return task.id;
}

function seedOrdinaryResults(projectId: string) {
  return db
    .insert(generationTasks)
    .values(
      projectImageUrls.slice(0, 2).map((url) => ({
        projectId,
        userId: owner,
        source: "agent",
        type: "image_generate" as const,
        provider: "fal",
        providerModel: "gpt-image-2",
        status: "succeeded" as const,
        requestPayload: {
          operation: "generate",
          payload: { prompt: "Fixture product preview", model: "gpt-image-2" },
        },
        results: [{ mediaId: randomUUID(), mediaType: "image" as const, url }],
      })),
    )
    .returning({ id: generationTasks.id });
}

async function expectCredits(reserved: number) {
  const [account] = await db.select({ credits: user.credits }).from(user).where(eq(user.id, owner));
  expect(account.credits).toBe(initialBalance - reserved);
  const records = await db
    .select({ type: creditRecords.type, amount: creditRecords.amount })
    .from(creditRecords)
    .where(eq(creditRecords.userId, owner));
  expect(records).toEqual(reserved ? [{ type: "decompose", amount: -reserved }] : []);
}

type Events = Awaited<ReturnType<typeof readEvents>>;

function submitted(events: Events) {
  return events.filter(
    ({ event, data }) => event === "action" && data._type === "generation_task_submitted",
  );
}

function visibleText(events: Events) {
  return events
    .filter(({ event }) => event === "message_delta")
    .map(({ data }) => data.text)
    .join("");
}

async function expectBriaAdmission(
  projectId: string,
  events: Events,
  id: string,
  priorId?: string,
) {
  const actions = submitted(events);
  const started = events.find(({ event }) => event === "run_started");
  expect(actions.map(({ data }) => data)).toMatchObject([
    { operation: "decompose", sourceShapeId, status: "queued" },
  ]);
  const tasks = (await projectGenerationTasks(projectId)).filter((task) => task.id !== priorId);
  expect(tasks).toMatchObject([
    {
      id: actions[0]?.data.taskId,
      source: "agent",
      provider: "fal",
      providerModel: "bria-ad-delayer",
      executionEngine: "cloudflare_workflow",
      executionPhase: "dispatching",
      creditsReserved: credits,
      requestPayload: {
        operation: "decompose",
        payload: { imageUrl: sourceImage, model: "bria-ad-delayer", textMode: "font" },
        metadata: {
          agent: {
            runId: started?.data.runId,
            toolCallId: id,
            toolName: "decompose_image",
            sourceShapeId,
          },
        },
        executionSpec: {
          adapterKind: "fal-decompose",
          endpoint: "bria/ad-delayer",
          input: { image_url: sourceImage, text_mode: "font" },
        },
      },
    },
  ]);
  const [task] = tasks;
  expect(task.idempotencyKey).toBe(`agent:${started?.data.runId}:${id}`);
  expect(
    await db
      .select()
      .from(generationDispatchOutbox)
      .where(eq(generationDispatchOutbox.taskId, task.id)),
  ).toHaveLength(1);
  await expectCredits(credits);
  return task.id;
}

describe("Agent Bria decomposition journey", () => {
  let projectId: string;
  const actualEngine = env.GENERATION_EXECUTION_ENGINE;
  const actualRuntimeUrl = env.GENERATION_RUNTIME_URL;
  const actualRuntimeToken = env.GENERATION_RUNTIME_SERVICE_TOKEN;

  beforeEach(async () => {
    makeModel.mockReset();
    env.GENERATION_EXECUTION_ENGINE = "cloudflare_workflow";
    env.GENERATION_RUNTIME_URL = undefined;
    env.GENERATION_RUNTIME_SERVICE_TOKEN = undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("Unexpected external call in Bria fixture");
      }),
    );
    await createTestUser({ id: owner, credits: initialBalance });
    await grantGenerationClearance({ userId: owner, sessionId: `${owner}-session` });
    projectId = (await createTestProject(owner)).id;
    await saveCanvas(projectId, canvasContext);
  });

  afterEach(() => {
    env.GENERATION_EXECUTION_ENGINE = actualEngine;
    env.GENERATION_RUNTIME_URL = actualRuntimeUrl;
    env.GENERATION_RUNTIME_SERVICE_TOKEN = actualRuntimeToken;
    vi.unstubAllGlobals();
  });

  it("admits an explicit Bria edit using font output and the Workflow engine", async () => {
    stubModel(() => split("direct-bria"));
    const events = await chat(createApp(), projectId, directRequest);
    expect(events.some(({ event }) => event === "question")).toBe(false);
    expect(credits).toBe(40);
    await expectBriaAdmission(projectId, events, "direct-bria");
  });

  it.each([apply, keep])("asks before billing a Bria follow-up and supports %s", async (answer) => {
    const priorId = await seedPriorResult(projectId);
    const selectedRevision = { ...canvasContext, selectedShapeIds: [imageIds[1]] };
    const model = stubModel((step, prompt) => {
      if (step === 0)
        return split("ask-bria", { mode: "confirm_editable_text", sourceTaskId: priorId });
      expect(step).toBe(1);
      expect(prompt).toContain("Use the user's chosen split mode in a fresh tool call.");
      return split("confirmed-bria", { mode: "editable_text", referenceId: imageIds[1] });
    });
    const first = pendingQuestion(
      await chat(createApp(), projectId, followUpRequest, selectedRevision),
      "single",
    );
    expect(first.question.question).toMatchObject({
      prompt: expect.stringContaining("40 credits"),
      options: [apply, keep],
    });
    expect((await projectGenerationTasks(projectId)).map(({ id }) => id)).toEqual([priorId]);
    await expectCredits(0);
    const scope = questionScope(projectId, first);
    const body = { ...scope, answer, canvasContext: selectedRevision };
    const events = await readEvents(await post(createApp(), "questions/answer", body));
    if (answer === keep) {
      expect(visibleText(events)).toContain("Your current result has been kept");
      expect(submitted(events)).toEqual([]);
      expect(model.doStreamCalls).toHaveLength(1);
      expect((await projectGenerationTasks(projectId)).map(({ id }) => id)).toEqual([priorId]);
      await expectCredits(0);
      return;
    }
    const taskId = await expectBriaAdmission(projectId, events, "confirmed-bria", priorId);
    expect(model.doStreamCalls).toHaveLength(2);
    const replay = await post(createApp(), "questions/answer", body);
    expect(await parseQuestionResponse(replay)).toEqual(await getQuestion(createApp(), scope));
    expect((await projectGenerationTasks(projectId)).map(({ id }) => id).sort()).toEqual(
      [priorId, taskId].sort(),
    );
    await expectCredits(credits);
  });

  it("explains two prior ordinary images without treating the Bria follow-up as a paid rerun", async () => {
    const prior = await seedOrdinaryResults(projectId);
    const review = vi.fn<outputReview.ReviewOutput>(async ({ evidence }) => ({
      claims: [
        {
          kind: "completion",
          action: "image_generate",
          evidenceId: evidence.find((item) => item.action === "image_generate")?.id ?? null,
        },
      ],
      documents: [],
      inventory: false,
      wrongLanguage: false,
    }));
    using _reviewProvider = vi.spyOn(outputReview, "reviewWithModel").mockReturnValue(review);
    stubModel((_step, prompt) => {
      expect(prompt).toContain("image_generate");
      return "<message>The last task produced an ordinary image without extracting editable text. Bria AD Delayer can extract it.</message>";
    });
    const events = await chat(createApp(), projectId, followUpRequest);
    expect(review).toHaveBeenCalledTimes(1);
    expect(visibleText(events)).toContain("ordinary image without extracting editable text");
    expect(visibleText(events)).toContain("Bria AD Delayer");
    expect(events.some(({ event }) => event === "question" || event === "action")).toBe(false);
    expect((await projectGenerationTasks(projectId)).map(({ id }) => id).sort()).toEqual(
      prior.map(({ id }) => id).sort(),
    );
    await expectCredits(0);
  });

  it("answers a price-only follow-up on an empty canvas using the information mode", async () => {
    const emptyCanvas = { ...canvasContext, shapes: [], selectedShapeIds: [] };
    await saveCanvas(projectId, emptyCanvas);
    const brief = "Write a poster brief in English without generating an image.";
    const reply = "Use a short headline and one call to action.";
    await startAgentRun({
      projectId,
      userId: owner,
      model: "fixture",
      selectedSkillId: null,
      userMessage: { text: brief, content: [{ type: "text", content: brief }] },
      assistantCompletion: { text: reply, content: [{ type: "text", content: reply }] },
    });
    stubModel(() => split("quote", { mode: "information" }));
    const events = await chat(
      createApp(),
      projectId,
      "How many credits does Bria AD Delayer cost to extract editable text? I am only asking for the price.",
      emptyCanvas,
    );
    expect(visibleText(events)).toContain(`${credits} credits per run`);
    expect(events.at(-1)).toMatchObject({ event: "done", data: { status: "completed" } });
    expect(makeModel).toHaveBeenCalled();
    expect(events.some(({ event }) => event === "question" || event === "action")).toBe(false);
    expect(await projectGenerationTasks(projectId)).toEqual([]);
    await expectCredits(0);
  });

  it.each([
    ["How much is Bria?", "40 credits"],
    ["Bria 怎么收费？", "40 积分"],
    ["Can Bria AD Delayer extract editable text?", "editable text layers"],
    ["Bria 支持提取可编辑文字吗？", "可编辑文本"],
  ])("directly answers the complete question %s", async (message, answer) => {
    stubModel(() => split("quote", { mode: "information" }));
    const events = await chat(createApp(), projectId, message);
    expect(visibleText(events)).toContain(answer);
    expect(makeModel).toHaveBeenCalled();
    expect(await projectGenerationTasks(projectId)).toEqual([]);
    await expectCredits(0);
  });

  it.each([
    "How much does Bria AD Delayer cost? Then create a poster for my bakery.",
    "Remove the background without using Bria AD Delayer.",
    "Retry the failed poster generation without Bria AD Delayer.",
    "Translate into Chinese: How much does Bria AD Delayer cost?",
  ])("leaves the full request available to the model for %s", async (message) => {
    const model = stubModel(() => "<message>I can help with that.</message>");
    const events = await chat(createApp(), projectId, message);
    expect(visibleText(events)).toBe("I can help with that.");
    expect(model.doGenerateCalls).toHaveLength(0);
    expect(model.doStreamCalls).toHaveLength(1);
    expect(JSON.stringify(model.doStreamCalls[0]?.prompt)).toContain(message);
    expect(await projectGenerationTasks(projectId)).toEqual([]);
    await expectCredits(0);
  });

  it("quotes the fee for an information-only request without asking or submitting", async () => {
    const priorId = await seedPriorResult(projectId);
    stubModel(() => split("price-only", { mode: "information" }));
    const events = await chat(
      createApp(),
      projectId,
      "How much does Bria AD Delayer cost to extract editable text layers?",
    );
    expect(visibleText(events)).toContain("40 credits");
    expect(events.some(({ event }) => event === "question" || event === "action")).toBe(false);
    expect((await projectGenerationTasks(projectId)).map(({ id }) => id)).toEqual([priorId]);
    await expectCredits(0);
  });

  it("does not offer a paid model switch when Fal cannot execute Bria", async () => {
    const priorId = await seedPriorResult(projectId);
    stubModel(() =>
      split("unavailable-switch", { mode: "confirm_editable_text", sourceTaskId: priorId }),
    );
    const events = await chat(createApp(false), projectId, followUpRequest);
    expect(visibleText(events)).toContain("supports Bria AD Delayer");
    expect(visibleText(events)).toContain("cannot currently submit a Bria task");
    expect(events.some(({ event }) => event === "question" || event === "action")).toBe(false);
    expect((await projectGenerationTasks(projectId)).map(({ id }) => id)).toEqual([priorId]);
    await expectCredits(0);
  });

  it("reports unavailable Bria without letting the model repaint instead", async () => {
    const model = stubModel((step) => {
      if (step === 0) return split("unavailable-bria");
      if (step === 1)
        return {
          id: "fallback-redraw",
          name: "generate_image",
          input: { prompt: "Redraw the poster with the text recreated." },
        };
      return "Bria is unavailable here. No image was generated.";
    });
    const events = await chat(createApp(false), projectId, directRequest);
    expect(visibleText(events)).toMatch(
      /bria.*(?:unavailable|not available|cannot currently submit)/i,
    );
    expect(model.doStreamCalls).toHaveLength(1);
    expect(submitted(events)).toEqual([]);
    expect(await projectGenerationTasks(projectId)).toEqual([]);
    await expectCredits(0);
  });
});
