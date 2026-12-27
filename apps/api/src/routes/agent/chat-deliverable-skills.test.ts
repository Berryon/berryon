import { asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, expect, it, onTestFinished, vi } from "vitest";
import { db } from "../../db";
import { agentEvents, agentRuns, agentSteps, balanceLedger } from "../../db/schema";
import { grantGenerationClearance } from "../../lib/generation-clearance-service";
import * as generation from "../../lib/generation-task-service";
import { createActiveGenerationLimitError } from "../../lib/generation-task-service-helpers";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import {
  createScriptedModel,
  emptyCanvas,
  getAssistant,
  imageCandidate,
  imageCanvas,
  imageIds,
  type ModelResponder,
  owner,
  pendingQuestion,
  post,
  projectGenerationTasks,
  projectImageUrls,
  questionScope,
  readEvents,
  saveCanvas,
} from "./agent-question-journey.test-helpers";
import * as counts from "./deliverables/image-output-count";
import agentRoute from "./index";
import * as mastra from "./mastra-model";
import { classifyStep } from "./output-review.test-support";
import { getProductSkillDefinition } from "./skill-registry";

const { fixtureIds } = vi.hoisted(() => ({
  fixtureIds: ["fixture-logo", "fixture-photo", "fixture-text", "fixture-layout"],
}));
vi.mock("@repo/shared", async (load) => {
  const actual = await load<typeof import("@repo/shared")>();
  return {
    ...actual,
    isOfficialSkillId: (id: unknown) =>
      actual.isOfficialSkillId(id) || (typeof id === "string" && fixtureIds.includes(id)),
  };
});
vi.mock("./deliverable-skills", () => ({
  loadDeliverableSkills: () =>
    fixtureIds.map((id) => {
      const label = { en: "Output", "zh-CN": "输出" };
      return {
        id,
        title: id,
        description: "Test registration",
        category: id === "fixture-logo" ? "brand" : "social",
        inputs: [],
        slots: [
          {
            key: "image",
            name: label,
            count: ["fixture-photo", "fixture-text"].includes(id) ? 5 : 3,
            generation: {
              operation: "image_generate",
              model: "seedream-5-lite",
              aspectRatio: "1:1",
              imageSize: "2K",
              framing: "fixed",
            },
            inputRoles: [],
            dependsOn: [],
            promptTemplate: "Test rendering",
          },
        ],
        taskDraft: { revision: 1, template: label, placeholders: {} },
        cover: { assetKey: "/test.png", alt: label },
        samples: [],
        recommended: false,
        order: 0,
        instructions: `Fixture instructions for ${id}`,
        references: {},
      };
    }),
}));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: async () => ({
    user: { id: "question-journey-owner" },
    session: { id: "skill-session" },
  }),
  isMockSessionEnabled: () => false,
}));
vi.mock("../../lib/generation-runtime-dispatch", async (original) => ({
  ...(await original<typeof import("../../lib/generation-runtime-dispatch")>()),
  dispatchGenerationTask: vi.fn(),
}));
const submit = vi.spyOn(generation, "submitGenerationTask");
const app = new Hono()
  .use("*", servicesMiddleware(createMockServices()))
  .route("/api/agent", agentRoute);
let projectId: string;
beforeEach(async () => {
  submit.mockReset();
  await createTestUser({ id: owner, balanceMicroUsd: 10_000_000 });
  await grantGenerationClearance({ userId: owner, sessionId: "skill-session" });
  projectId = (await createTestProject(owner)).id;
  vi.spyOn(counts, "readImageOutputCounts").mockResolvedValue([]);
});

function script(respond: ModelResponder, narration?: string) {
  const model = createScriptedModel(respond, narration);
  vi.spyOn(mastra, "createMastraModel").mockReturnValue({
    model: model as unknown as mastra.MastraAgentLanguageModel,
    identity: { provider: "deepseek", protocol: "openai-chat-completions", model: "fixture" },
  });
  return model;
}

function chat(skillId: string, content: string, source?: string) {
  return post(app, "chat", {
    projectId,
    canvasContext: emptyCanvas,
    agentEngine: "mastra",
    content: [
      { type: "skill", skillId },
      ...(source
        ? [{ type: "references", items: [{ id: "source", url: source, label: "Reference" }] }]
        : []),
      { type: "text", content },
    ],
  });
}

it.each([
  ["fixture-photo", ["hero", "daylight", "stone", "claim A", "claim B"]],
  ["fixture-text", ["cover", "point A", "point B", "point C", "CTA"]],
  ["fixture-logo", ["tote", "mug", "box"]],
  ["fixture-layout", ["poster", "banner", "story"]],
] as const)("submits distinct canvas tasks for the %s chip", async (id, pieces) => {
  const source = id === "fixture-text" ? undefined : projectImageUrls[1];
  const references =
    id === "fixture-logo"
      ? {
          exactLogo: {
            referenceId: "composer:source",
            anchor: "center",
            widthFraction: 0.2,
            marginFraction: 0,
          },
        }
      : source
        ? { referenceIds: ["composer:source"] }
        : {};
  vi.mocked(counts.readImageOutputCounts).mockResolvedValue(pieces.map(() => 1));
  const model = script((step) =>
    step === 0
      ? pieces.map((piece, index) => ({
          id: `piece-${index}`,
          name: "generate_image",
          input: {
            prompt: `Create the ${piece}`,
            artifactIntent: piece,
            numberOfImages: 1,
            baseReferenceId: null,
            ...references,
          },
        }))
      : "Could not submit.",
  );
  const events = await readEvents(await chat(id, "Generate the requested set.", source));
  expect(submit).toHaveBeenCalledTimes(pieces.length);
  const tasks = await projectGenerationTasks(projectId);
  expect(tasks).toHaveLength(pieces.length);
  expect(tasks.every((task) => task.status === "queued")).toBe(true);
  if (id === "fixture-logo") {
    for (const task of tasks)
      expect(task.requestPayload).toMatchObject({ metadata: { exactLogo: { logoUrl: source } } });
  } else if (source) {
    for (const task of tasks)
      expect(task.requestPayload).toMatchObject({ payload: { referenceImages: [source] } });
  }
  expect(model.doStreamCalls).toHaveLength(1);
  const prompt = JSON.stringify(model.doStreamCalls[0].prompt);
  expect(prompt).toContain(`Default set: ${pieces.length} separate finished images`);
  expect(prompt).not.toContain("{{");
  expect(prompt).not.toContain("Deliverable ledger (server-owned)");
  const runId = events.find((e) => e.event === "run_started")?.data.runId;
  for (const [index, piece] of pieces.entries()) {
    expect(submit.mock.calls[index]).toMatchObject([
      {
        source: "agent",
        type: "image_generate",
        request: { prompt: expect.stringContaining(piece) },
      },
      { idempotencyKey: `agent:${runId}:piece-${index}` },
    ]);
  }
  const assistant = await getAssistant(app, projectId);
  expect(assistant.run?.status).toBe("completed");
  expect(assistant.content.filter((s) => s.type === "generation_task")).toHaveLength(pieces.length);
});

it.each([true, false])(
  "keeps draft provenance separate from product references (valid=%s)",
  async (valid) => {
    const canvasContext = imageCanvas();
    await saveCanvas(projectId, canvasContext);
    script((step) =>
      step
        ? "No changes."
        : {
            id: "claim",
            name: "generate_image",
            input: {
              prompt: "A new square composition with the original pair of tins",
              baseReferenceId: null,
              referenceIds: [imageIds[0]],
              supersedesShapeIds: [valid ? imageIds[1] : "shape:unknown"],
              aspectRatio: "1:1",
            },
          },
    );
    await readEvents(
      await post(app, "chat", {
        projectId,
        canvasContext,
        agentEngine: "mastra",
        content: [
          { type: "skill", skillId: "fixture-photo" },
          {
            type: "text",
            content: "Redo the second graphic from the original photo. Keep both tins.",
          },
        ],
      }),
    );
    const tasks = await projectGenerationTasks(projectId);
    expect(tasks).toHaveLength(valid ? 1 : 0);
    if (valid) {
      expect(tasks[0].requestPayload).toMatchObject({
        payload: { referenceImages: [projectImageUrls[0]] },
        metadata: { agentArtifact: { supersedesShapeIds: [imageIds[1]] } },
      });
      expect(tasks[0].requestPayload).not.toHaveProperty("metadata.agentArtifact.editBaseUrl");
    }
  },
);

it("resumes the same Skill after clarification and submits only the requested slide", async () => {
  script((step) =>
    step === 0
      ? {
          id: "ask-copy",
          name: "ask_user",
          input: { kind: "text", prompt: "What is the approved title?" },
        }
      : {
          id: "cover",
          name: "generate_image",
          input: { prompt: "Illustrate the cover", visibleCopy: ["Evening Orchard"] },
        },
  );
  const receipt = pendingQuestion(
    await readEvents(await chat("fixture-text", "Create just a cover. Ask for the title first.")),
    "text",
  );
  expect(submit).not.toHaveBeenCalled();
  await readEvents(
    await post(app, "questions/answer", {
      ...questionScope(projectId, receipt),
      answer: "Evening Orchard",
      canvasContext: emptyCanvas,
    }),
  );
  expect(submit).toHaveBeenCalledOnce();
  expect(await projectGenerationTasks(projectId)).toHaveLength(1);
});

it("permits inspecting a photo for discussion without starting a task", async () => {
  script((step) =>
    step === 0
      ? { id: "inspect", name: "inspect_image", input: { referenceId: "composer:source" } }
      : "We can use this product photo.",
  );
  await readEvents(
    await chat("fixture-photo", "Check the photo dimensions only.", projectImageUrls[1]),
  );
  const assistant = await getAssistant(app, projectId);
  expect(assistant.content).toContainEqual(
    expect.objectContaining({
      type: "action",
      action: expect.objectContaining({ type: "inspect_image", status: "success" }),
    }),
  );
  expect(submit).not.toHaveBeenCalled();
  expect(assistant.run?.status).toBe("completed");
});

it("stops after one full-queue receipt instead of failing each slide or retrying the set", async () => {
  submit.mockRejectedValue(createActiveGenerationLimitError({ limit: 8, activeCount: 8 }));
  const model = script(() =>
    ["cover", "point", "cta"].map((id) => ({
      id,
      name: "generate_image",
      input: { prompt: `Create the ${id}`, baseReferenceId: null },
    })),
  );
  await readEvents(await chat("fixture-text", "Create three slides."));
  const assistant = await getAssistant(app, projectId);
  expect(submit).toHaveBeenCalledOnce();
  expect(model.doStreamCalls).toHaveLength(1);
  expect(assistant.run?.status).toBe("failed");
  expect(JSON.stringify(assistant.content)).toContain("generation queue is full");
});

it("does not mark a rejected set as completed", async () => {
  submit.mockRejectedValue(new Error("provider unavailable"));
  script((step) =>
    step === 0
      ? { id: "cover", name: "generate_image", input: { prompt: "Create a cover" } }
      : "The task failed.",
  );
  await readEvents(await chat("fixture-text", "Create the cover only."));
  expect(submit).toHaveBeenCalledOnce();
  expect((await getAssistant(app, projectId)).run?.status).toBe("failed");
});

it("loads the native Skill on demand for planning without an image submission", async () => {
  const model = script((step) =>
    step === 0
      ? { id: "load", name: "skill", input: { name: "fixture-text" } }
      : "Start with a cover, three points and a call to action.",
  );
  await readEvents(
    await post(app, "chat", {
      projectId,
      agentEngine: "mastra",
      canvasContext: emptyCanvas,
      message: "Plan a social carousel. Just discuss it, no images.",
    }),
  );
  expect(model.doStreamCalls).toHaveLength(2);
  const [first, second] = model.doStreamCalls.map((call) => JSON.stringify(call.prompt));
  expect(first).toContain("fixture-text");
  expect(first).not.toContain("Default set: 5 separate finished images");
  expect(second).toContain("Default set: 5 separate finished images");
  expect(submit).not.toHaveBeenCalled();
  expect((await getAssistant(app, projectId)).run?.status).toBe("completed");
});

it("keeps the technique on the original brief across discussion and drops it on a switch", async () => {
  const model = script(() => "Discussing the package only.");
  const id = "fixture-logo";
  const technique = getProductSkillDefinition(id)!.instructions;
  const brief = "Plan the set. Do not generate.";
  await readEvents(await chat(id, brief));
  for (const message of [
    "How will you handle the box?",
    "Which parts are done?",
    "New topic: explain margins.",
  ]) {
    await readEvents(
      await post(app, "chat", {
        projectId,
        agentEngine: "mastra",
        canvasContext: emptyCanvas,
        message,
      }),
    );
  }
  await readEvents(await chat("fixture-text", "Let's plan a different project."));
  for (const { prompt } of model.doStreamCalls.slice(1, -1)) {
    const withTechnique = prompt.filter((part) => JSON.stringify(part).includes(technique));
    expect(withTechnique).toHaveLength(1);
    expect(withTechnique[0].role).toBe("user");
    expect(JSON.stringify(withTechnique[0])).toContain(brief);
    expect(JSON.stringify(prompt.at(-1))).not.toContain(technique);
    expect(JSON.stringify(prompt)).not.toContain("## User-selected Skill");
  }
  const switched = JSON.stringify(model.doStreamCalls.at(-1)?.prompt);
  expect(switched).not.toContain(technique);
  expect(switched).toContain("## User-selected Skill");
  expect(submit).not.toHaveBeenCalled();
});

it("does not submit an image when the user sends only a Skill chip", async () => {
  const model = script(() => "What topic should the carousel cover?");
  await readEvents(
    await post(app, "chat", {
      projectId,
      agentEngine: "mastra",
      canvasContext: emptyCanvas,
      content: [{ type: "skill", skillId: "fixture-text" }],
    }),
  );
  expect(JSON.stringify(model.doStreamCalls[0].prompt)).toContain(
    "A Skill chip alone does not authorize spending",
  );
  expect(submit).not.toHaveBeenCalled();
  expect((await getAssistant(app, projectId)).run?.status).toBe("completed");
});

it("reports a rejected submission after on-demand Skill activation", async () => {
  submit.mockRejectedValue(new Error("provider unavailable"));
  script((step) =>
    step === 0
      ? { id: "load", name: "skill", input: { name: "fixture-text" } }
      : step === 1
        ? { id: "cover", name: "generate_image", input: { prompt: "Create a cover" } }
        : "The task failed.",
  );
  await readEvents(
    await post(app, "chat", {
      projectId,
      agentEngine: "mastra",
      canvasContext: emptyCanvas,
      message: "Create just the cover for the social carousel.",
    }),
  );
  expect(submit).toHaveBeenCalledOnce();
  expect((await getAssistant(app, projectId)).run?.status).toBe("failed");
});

it("does not dispatch a quoted submission as ordinary chat when approval is missing", async () => {
  const response = await post(app, "chat", {
    projectId,
    agentEngine: "mastra",
    canvasContext: emptyCanvas,
    message: "Create the set",
    selectedSkillId: "fixture-text",
    roleBindings: { topic: ["Orchard"] },
  });
  expect(response.status).toBe(400);
  expect(submit).not.toHaveBeenCalled();
});

it.each(["submitted", "queue full", "silent repair"])(
  "keeps rejected narration out of a resumed image choice and its billing (%s)",
  async (outcome) => {
    vi.stubEnv("SELF_HOST_MODE", "false");
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });
    if (outcome === "queue full")
      submit.mockRejectedValueOnce(createActiveGenerationLimitError({ limit: 8, activeCount: 8 }));
    const canvasContext = imageCanvas();
    await saveCanvas(projectId, canvasContext);
    vi.mocked(counts.readImageOutputCounts).mockResolvedValue([1]);
    classifyStep.mockResolvedValueOnce({
      claims: [{ kind: "completion", action: "generate_image", evidenceId: null }],
      documents: [],
      inventory: false,
      wrongLanguage: false,
    });
    const narration = "I changed it to blue.";
    const repair = outcome === "silent repair";
    const edit = {
      id: "edit",
      name: "generate_image",
      input: {
        prompt: "Change the product to blue",
        referenceIds: [imageIds[0]],
        artifactIntent: "blue product",
      },
    };
    const model = script((step) => {
      if (repair && step === 0)
        return { ...edit, id: "invalid", input: { ...edit.input, unsupportedParameter: true } };
      return step === (repair ? 1 : 0) ? edit : "No changes.";
    }, narration);
    const initial = await readEvents(
      await post(app, "chat", {
        projectId,
        canvasContext,
        agentEngine: "mastra",
        content: [{ type: "text", content: "Change this product to blue." }],
      }),
    );
    const receipt = pendingQuestion(initial, "image");
    expect(submit).not.toHaveBeenCalled();
    const scope = questionScope(projectId, receipt);
    const resumed = await readEvents(
      await post(app, "questions/answer", {
        ...scope,
        answer: imageCandidate(receipt, imageIds[1]).id,
        canvasContext,
      }),
    );
    expect(submit).toHaveBeenCalledOnce();
    expect(model.doStreamCalls).toHaveLength(repair ? 2 : 1);
    const assistant = await getAssistant(app, projectId);
    const replay = await db.select().from(agentEvents).where(eq(agentEvents.runId, scope.runId));
    const rows = await db
      .select()
      .from(agentSteps)
      .where(eq(agentSteps.runId, scope.runId))
      .orderBy(asc(agentSteps.turnIndex));
    expect(JSON.stringify([initial, resumed, assistant, replay])).not.toContain(narration);
    const [run] = await db.select().from(agentRuns).where(eq(agentRuns.id, scope.runId));
    expect(run.billingStatus).toBe("charged");
    if (repair) {
      const ledger = await db.select().from(balanceLedger).where(eq(balanceLedger.userId, owner));
      expect(ledger).toContainEqual(
        expect.objectContaining({
          metadata: expect.objectContaining({
            agentRunId: scope.runId,
            excludedSteps: [expect.objectContaining({ turnIndex: 0 })],
            steps: [expect.objectContaining({ turnIndex: 1 })],
          }),
        }),
      );
    } else expect(run.chargedMicroUsd).toBe(0);
    const tasks = await projectGenerationTasks(projectId);
    if (outcome === "queue full") {
      expect(tasks).toHaveLength(0);
      expect(assistant.run?.status).toBe("failed");
      expect(JSON.stringify(assistant.content)).toContain("generation queue is full");
      expect(JSON.stringify([resumed, assistant, replay])).not.toContain("Generation submitted");
      expect(rows).toMatchObject([
        {
          responseContent: {
            discarded: true,
            processorCorrections: ["IMAGE_NARRATION_SUPPRESSED"],
          },
        },
      ]);
      return;
    }
    expect(tasks).toMatchObject([
      { requestPayload: { payload: { referenceImages: [projectImageUrls[1]] } } },
    ]);
    const notice = "Generation submitted. Check the canvas for progress.";
    expect(assistant.content).toContainEqual({ type: "text", content: notice });
    expect(
      replay.filter(
        (e) => e.type === "text_segment" && "role" in e.payload && e.payload.role === "assistant",
      ),
    ).toMatchObject([{ payload: { text: notice } }]);
    if (repair) {
      expect(rows).toMatchObject([
        {
          responseContent: {
            discarded: true,
            messageTexts: [],
            processorCorrections: ["IMAGE_NARRATION_SUPPRESSED"],
          },
        },
        { responseContent: { discarded: false, messageTexts: [notice] } },
      ]);
      return;
    }
    expect(rows).toMatchObject([
      {
        responseContent: {
          discarded: true,
          messageTexts: [notice],
          processorCorrections: ["IMAGE_NARRATION_REPLACED"],
        },
      },
    ]);
  },
);
