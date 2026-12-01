import { Agent } from "@mastra/core/agent";
import {
  AGENT_DELIVERABLE_SKILL_IDS,
  AGENT_EFFECT_SKILL_IDS,
  agentActionSchema,
  type BoardDispatch,
  type BoardProposal,
  type BoardSlot,
  boardDispatchSchema,
  isAgentEffectSkillId,
  isAgentProductSkillId,
} from "@repo/shared";
import { describe, expect, it, vi } from "vitest";
import { submitGenerationTask } from "../../lib/generation-task-service";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import * as media from "../../lib/media-resource-access";
import { buildInternalMarketingToolPrompt } from "../marketing-tools/internal-prompts";
import { buildAssistantActionSegments } from "./assistant-action-segments";
import { admitBoardSlots, type BoardGeneration } from "./brand-board-admission";
import { handleCreateBrandBoard } from "./brand-board-handler";
import {
  boardLogoInput,
  boardUuid,
  makeBoardFrame,
  nextBoardSlot,
  restoreBoardLogoAnswer,
} from "./brand-board-spec";
import * as store from "./brand-board-store";
import { testBrandContext } from "./brand-context.fixture";
import * as acks from "./canvas-action-ack-wait";
import { restoreQuestionExecutionState, snapshotQuestionExecutionState } from "./mastra-question";
import { buildAgentSessionRequest } from "./model-request";
import {
  getNativeSkills,
  getProductSkillDefinition,
  getProductSkillMetadata,
  productSkillRegistry,
  resolveEffectSkill,
} from "./skill-registry";
import type { EmitActionContext } from "./tool-execution";
import { generationSegments } from "./tool-execution";
import { buildAgentTools } from "./tools";

vi.mock("../../db", () => ({ db: {} }));
vi.mock("../../lib/generation-task-service", () => ({ submitGenerationTask: vi.fn() }));

describe("native skill registry", () => {
  it("registers official effects with readable instructions and references", async () => {
    expect(productSkillRegistry.map((skill) => skill.id).sort()).toEqual(
      [...AGENT_EFFECT_SKILL_IDS, ...AGENT_DELIVERABLE_SKILL_IDS].sort(),
    );
    expect(
      productSkillRegistry
        .filter((skill) => skill.kind === "effect")
        .map((skill) => skill.id)
        .sort(),
    ).toEqual([...AGENT_EFFECT_SKILL_IDS].sort());
    expect(
      productSkillRegistry.filter((skill) => skill.kind === "deliverable").map((skill) => skill.id),
    ).toEqual(AGENT_DELIVERABLE_SKILL_IDS);
    const agent = new Agent({
      id: "skill-contract-test",
      name: "Skill Contract Test",
      instructions: "Inspect official skills.",
      model: "openai/gpt-4.1",
      skills: getNativeSkills(),
    });
    expect((await agent.listSkills()).map((skill) => skill.name)).toEqual(
      productSkillRegistry.map((skill) => skill.id),
    );
    for (const definition of productSkillRegistry) {
      const skill = await agent.getSkill(definition.id);
      expect(skill?.instructions).toBe(definition.instructions);
      if (definition.kind === "deliverable") {
        expect(definition.instructions).toContain("create_brand_board");
        continue;
      }
      expect(skill?.references).toContain("recipe.md");
      if (definition.id === "big-head-photo-maker") {
        expect(definition.instructions).toContain("exactly one source photograph");
        expect(definition.instructions).toContain(
          "keeps the source photograph's framing and aspect ratio",
        );
        expect(definition.instructions).not.toContain("text-to-image");
        continue;
      }
      if (definition.id === "retro-geometric-poster-maker") {
        expect(definition.instructions).toContain("exactly one source photograph");
        expect(definition.instructions).toContain("always one 3:4 portrait print");
        expect(definition.instructions).not.toContain("text-to-image");
        continue;
      }
      expect(definition.instructions).toContain(
        "preserve the chosen primary reference's aspect ratio",
      );
      expect(definition.instructions).toContain("Set preserveReferenceId");
      expect(definition.instructions).not.toContain("Call inspect_image");
      expect(definition.instructions).toContain("server verifies its source dimensions");
    }
  });
  it("keeps each recipe equal to the marketing tool recipe", () => {
    for (const skill of productSkillRegistry.filter((skill) => skill.kind === "effect"))
      expect(skill.recipe).toEqual(buildInternalMarketingToolPrompt({ toolSlug: skill.id }));
  });
  it("projects only native metadata", () => {
    expect(getProductSkillMetadata()).toEqual(
      productSkillRegistry.map(({ id, kind, title, description, version }) => ({
        kind,
        id,
        title,
        description,
        version,
      })),
    );
    expect(getProductSkillDefinition("missing")).toBeUndefined();
  });
});

describe("Logo → brand board", () => {
  const logo = { id: "logo", label: "Primary", url: "https://img.berryon.ai/uploads/logo.png" };
  const proposal: BoardProposal = {
    logoReferenceId: "logo",
    palette: [
      { hex: "#334455", role: "ink" },
      { hex: "#09090b", role: "paper" },
    ],
    typeDirection: { fontFamily: "Manrope", specimen: "Forma in motion" },
    motif: { feature: "oval counter", transformation: "enlarge and crop into overlapping bands" },
    application: {
      name: "Perfume carton",
      scene: "Blind-embossed folded paper on a dressing table",
    },
  };
  const boardId = boardUuid("project", "run");
  const kit = { ...testBrandContext, references: [{ ...testBrandContext.references[0], ...logo }] };
  const frame = makeBoardFrame(boardId, logo, proposal, kit);
  it("keeps product identity and effect recipes separate", () => {
    expect(isAgentProductSkillId("logo-brand-board")).toBe(true);
    expect(isAgentEffectSkillId("logo-brand-board")).toBe(false);
    expect(
      resolveEffectSkill(getProductSkillDefinition("logo-brand-board"), undefined),
    ).toBeUndefined();
    expect(resolveEffectSkill(undefined, "logo-brand-board")).toBeUndefined();
  });
  it("uses current selections first, deduplicates logos and surfaces missing and ambiguous inputs", async () => {
    const ctx = { projectId: "project", userId: "user" };
    vi.spyOn(media, "assertMediaResourceAccess").mockResolvedValue();
    vi.spyOn(media, "accessibleMediaResourceKeys").mockImplementation(
      async (_, keys) => new Set(keys),
    );
    const boardLogoCandidates = async (input: Parameters<typeof boardLogoInput>[0]) =>
      (await boardLogoInput(input)).logos;
    expect(await boardLogoCandidates(ctx)).toEqual([]);
    const copy = {
      ...kit.references[0],
      id: "copy",
      url: logo.url.replace("img.berryon.ai", "cdn.berryon.ai"),
    };
    const other = {
      ...copy,
      id: "other",
      note: "Alternate logo",
      url: "https://img.berryon.ai/uploads/other.png",
    };
    const brandContext = {
      ...kit,
      references: [...kit.references, copy, { ...other, type: "product" as const }],
    };
    expect((await boardLogoCandidates({ ...ctx, brandContext })).map((c) => c.id)).toEqual([
      "logo",
    ]);
    const many = { ...brandContext, references: [...brandContext.references, other] };
    expect((await boardLogoCandidates({ ...ctx, brandContext: many })).map((c) => c.id)).toEqual([
      "logo",
      "other",
    ]);
    expect(
      (await boardLogoCandidates({ ...ctx, brandContext: many, boardLogoChoice: "other" })).map(
        (c) => c.id,
      ),
    ).toEqual(["other"]);
    const boardCtx: EmitActionContext = {
      ...ctx,
      aiService: {} as EmitActionContext["aiService"],
      runId: "run",
      toolResultTexts: [],
      brandContext: many,
      selectedSkill: getProductSkillDefinition("logo-brand-board"),
    };
    const second = "@Logo → brand boardUse the one [other] please";
    expect((await boardLogoInput({ ...boardCtx, userMessage: second })).choice).toBe("other");
    expect(
      (
        await boardLogoInput({
          ...boardCtx,
          userMessage: `[logo]\n\n${second}`,
          currentEditRequest: second,
        })
      ).choice,
    ).toBe("other");
    expect(
      (await boardLogoInput({ ...boardCtx, userMessage: "Use the Alternate logo please" })).choice,
    ).toBe("other");
    expect(
      (await boardLogoInput({ ...boardCtx, userMessage: "[logo] and [other]" })).choice,
    ).toBeUndefined();
    await restoreBoardLogoAnswer(boardCtx, second);
    const restored = {
      ...ctx,
      aiService: boardCtx.aiService,
      runId: "run",
      toolResultTexts: [],
      selectedSkill: boardCtx.selectedSkill,
      brandContext: many,
      ...restoreQuestionExecutionState(snapshotQuestionExecutionState(boardCtx)),
    };
    expect(restored.boardLogoChoice).toBe("other");
    await restoreBoardLogoAnswer(restored, "Use blue paper");
    expect(restored.boardLogoChoice).toBe("other");
    vi.mocked(media.accessibleMediaResourceKeys).mockResolvedValueOnce(
      new Set([media.mediaResourceKey(other.url)]),
    );
    expect((await boardLogoInput({ ...ctx, brandContext: many })).urls).toEqual([other.url]);
    const explicit = {
      ...other,
      id: "upload",
      label: "Upload",
      currentTurn: true,
      source: "attached" as const,
    };
    expect(
      await boardLogoCandidates({ ...ctx, brandContext: many, referenceCatalog: [explicit] }),
    ).toEqual([explicit]);
    vi.mocked(media.assertMediaResourceAccess).mockRejectedValueOnce(
      new Error("Selected attachment unavailable"),
    );
    await expect(
      boardLogoInput({ ...ctx, brandContext: many, referenceCatalog: [explicit] }),
    ).rejects.toThrow("Selected attachment unavailable");
    vi.restoreAllMocks();
  });
  it("bounds kit palette roles and falls back from blank brand names", () => {
    const normalized = makeBoardFrame(
      boardId,
      logo,
      { ...proposal, brandName: "Fallback" },
      {
        ...kit,
        brandName: "   ",
        colors: [{ ...kit.colors[0], usage: `  ${"x".repeat(200)}` }],
      },
    );
    const prefix = "x".repeat(119);
    const clipped = makeBoardFrame(boardId, logo, proposal, { ...kit, brandName: `${prefix}🎨` });
    expect(clipped.brandName).toBe(prefix);
    expect(normalized.brandName).toBe("Fallback");
    expect(normalized.palette[0].role).toBe("x".repeat(120));
  });
  it("applies ordered kit swatches and catalog typography to four distinct directions", () => {
    expect(frame.palette.map((c) => c.hex)).toEqual(["#09090B", "#334455"]);
    expect(frame.typeDirection.fontFamily).toBe("Inter");
    const named = {
      ...kit,
      typography: { ...kit.typography, primaryFontId: undefined, headlineFont: "Playfair Display" },
    };
    expect(makeBoardFrame(boardId, logo, proposal, named).typeDirection.fontId).toBe(
      "playfair-display",
    );
    expect(
      makeBoardFrame(boardId, logo, proposal, {
        ...named,
        typography: {
          ...named.typography,
          headlineFont: "Custom House",
          bodyFont: undefined,
          fontFamilies: [],
        },
      }).typeDirection,
    ).toMatchObject({ fontId: "manrope", kitFamily: "Custom House" });
    expect(frame.slots.map((s) => s.aspectRatio)).toEqual(["1:1", "4:3", "4:3", "4:3"]);
    expect(new Set(frame.slots.map((s) => s.prompt)).size).toBe(4);
    expect(frame.slots[0].prompt).toContain("No letters, no wordmark, no complete logo");
    expect(frame.slots[3].prompt).toContain("Blind-embossed");
    for (const slot of frame.slots) expect(slot.prompt).toContain(kit.agentSummary.promptPrefix);
  });
  function admission(slots = frame.slots) {
    const controller = new AbortController();
    return {
      slots,
      controller,
      signal: controller.signal,
      save: vi.fn(async () => true),
      delay: vi.fn(async () => {}),
      notify: vi.fn(async () => {}),
      submit: vi.fn(
        async (slot: BoardSlot): Promise<BoardGeneration> => ({
          taskId: slot.taskId,
          mediaType: "image",
          status: "queued",
          aspectRatio: slot.aspectRatio,
          prompt: slot.prompt,
        }),
      ),
    };
  }
  it("requires a successful save before admission", async () => {
    const options = admission();
    options.save.mockResolvedValue(false);
    await expect(admitBoardSlots(options)).rejects.toThrow("not saved");
    expect(options.submit).not.toHaveBeenCalled();
  });
  it("continues after a local failure and stops on an account rejection", async () => {
    const options = admission();
    options.submit
      .mockRejectedValueOnce(new Error("slot failed"))
      .mockResolvedValueOnce({
        taskId: frame.slots[1].taskId,
        mediaType: "image",
        status: "queued",
      })
      .mockRejectedValueOnce(
        new GenerationTaskSubmissionError("credits", 402, "INSUFFICIENT_CREDITS"),
      );
    const result = await admitBoardSlots(options);
    expect(result.tasks.map((t) => t.taskId)).toEqual([frame.slots[1].taskId]);
    expect(result.failures.map((f) => f.slotId)).toEqual(["secondary-graphic", "tote"]);
    expect(options.submit).toHaveBeenCalledTimes(3);
  });
  it("backs off with the same ID and stops new admissions on disconnect", async () => {
    const options = admission();
    options.submit.mockRejectedValueOnce(
      new GenerationTaskSubmissionError("busy", 429, "ACTIVE_GENERATION_LIMIT_REACHED"),
    );
    options.notify.mockImplementationOnce(async () => options.controller.abort());
    const result = await admitBoardSlots(options);
    expect(options.delay).toHaveBeenCalledTimes(1);
    expect(options.submit.mock.calls.map(([s]) => s.taskId)).toEqual([
      frame.slots[0].taskId,
      frame.slots[0].taskId,
    ]);
    expect(result.tasks).toHaveLength(1);
  });
  it("replays stable task IDs and retries exactly one slot with the next attempt", async () => {
    const replay = makeBoardFrame(boardId, logo, proposal, kit);
    expect(replay.slots).toEqual(frame.slots);
    const previous = frame.slots[2];
    const retry = nextBoardSlot(boardId, previous, "use red canvas");
    expect(retry).toMatchObject({ attempt: 2, slotId: "tote", previousTaskId: previous.taskId });
    expect(retry.taskId).not.toBe(previous.taskId);
    expect(nextBoardSlot(boardId, previous, "use red canvas")).toEqual(retry);
    const options = admission([retry]);
    expect((await admitBoardSlots(options)).tasks).toHaveLength(1);
    expect(options.submit).toHaveBeenCalledTimes(1);
  });
  it("dispatches the validated spec before any paid request, replays the original keys, and admits only the revised slot", async () => {
    const history: Awaited<ReturnType<typeof store.loadBoardHistory>> = [];
    const signals: string[] = [];
    let saved: BoardDispatch | undefined;
    vi.spyOn(media, "accessibleMediaResourceKeys").mockImplementation(
      async (_, keys) => new Set(keys),
    );
    vi.spyOn(store, "loadBoardHistory").mockResolvedValue(history);
    vi.spyOn(store, "boardSaveMatches").mockResolvedValue(true);
    vi.spyOn(store, "boardTaskStatus").mockResolvedValue("failed");
    vi.spyOn(media, "assertMediaResourceAccess").mockResolvedValue(undefined);
    vi.spyOn(acks, "waitForCanvasActionAcks").mockImplementation(async ({ toolCallIds }) => {
      signals.push("ack");
      return new Map([[toolCallIds[0], { status: "success" }]]);
    });
    const ctx: EmitActionContext = {
      aiService: {} as EmitActionContext["aiService"],
      runId: boardUuid("run"),
      userId: "user",
      projectId: boardUuid("project"),
      toolResultTexts: [],
      brandContext: {
        ...kit,
        references: [
          ...kit.references,
          {
            ...kit.references[0],
            type: "layout",
            url: "https://img.berryon.ai/uploads/layout.png",
          },
        ],
      },
      selectedSkill: getProductSkillDefinition("logo-brand-board"),
      beforeCanvasActionDispatch: async (tool) => {
        saved = boardDispatchSchema.parse(tool.input.board);
        history.unshift({
          board: saved,
          runId: ctx.runId,
          runStatus: "completed",
          callId: tool.toolUseId,
        });
        signals.push("persist");
      },
    };
    vi.mocked(submitGenerationTask).mockImplementation(async (input, options) => {
      expect(input).toMatchObject({
        type: "image_generate",
        source: "agent",
        request: {
          model: "nano-banana-2",
          numberOfImages: 1,
          imageSize: "1K",
          referenceImages: [logo.url],
        },
      });
      expect(options?.idempotencyKey).toBe(`board:${options?.taskId}`);
      signals.push("submit");
      return { id: options!.taskId!, status: "queued" } as Awaited<
        ReturnType<typeof submitGenerationTask>
      >;
    });
    const stream = {
      writeSSE: vi.fn(async (event: { data: string }) => {
        const action = agentActionSchema.parse(JSON.parse(event.data));
        signals.push(action._type);
      }),
    };
    const tool = {
      name: "create_brand_board",
      toolUseId: "call",
      input: { operation: { mode: "create", ...proposal } },
    };
    try {
      const initial = await handleCreateBrandBoard(tool, stream, ctx);
      expect(initial.generationTasks).toHaveLength(4);
      const status = { ...initial, toolName: tool.name, toolCallId: tool.toolUseId };
      expect(generationSegments(status)).toHaveLength(4);
      expect(buildAssistantActionSegments([status])).toHaveLength(1);
      expect(signals.slice(0, 4)).toEqual(["persist", "create_brand_board", "ack", "submit"]);
      const keys = vi
        .mocked(submitGenerationTask)
        .mock.calls.map(([, options]) => options?.idempotencyKey);
      expect(new Set(keys).size).toBe(4);
      await handleCreateBrandBoard(tool, stream, ctx);
      expect(
        vi
          .mocked(submitGenerationTask)
          .mock.calls.slice(4)
          .map(([, opts]) => opts?.idempotencyKey),
      ).toEqual(keys);
      const original = history[0].board;
      if (original.mode !== "create") throw new Error("Expected creation");
      const previous = original.frame.slots[2];
      vi.spyOn(store, "savedBoardBindings").mockResolvedValue({ tote: previous.taskId });
      const revision = await handleCreateBrandBoard(
        {
          name: tool.name,
          toolUseId: "retry",
          input: { operation: { mode: "retry", boardId: original.frame.boardId, slotId: "tote" } },
        },
        stream,
        {
          ...ctx,
          runId: boardUuid("new-run"),
          selectedSkill: undefined,
          canvasShapeIds: new Set([store.boardShapeId(original.frame.boardId)]),
        },
      );
      expect(revision.generationTasks).toHaveLength(1);
      expect(revision.generationTasks?.[0].taskId).not.toBe(previous.taskId);
      expect(vi.mocked(submitGenerationTask)).toHaveBeenCalledTimes(9);
    } finally {
      vi.restoreAllMocks();
    }
  });
  it("publishes the native creation schema only for selected launches or grounded revisions", async () => {
    const names = (await buildAgentTools()).map((tool) => tool.name);
    expect(names).not.toContain("create_brand_board");
    const tools = await buildAgentTools({ includeBrandBoard: true, boardSelected: true });
    const boardTool = tools.filter((tool) => tool.name === "create_brand_board");
    expect(
      buildAgentSessionRequest({
        currentMessage: "Create a brand board",
        chatHistory: [],
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 100, h: 100 },
        },
        tools: boardTool,
      }).request.disableParallelToolCalls,
    ).toBe(true);
    expect(tools.find((tool) => tool.name === "create_brand_board")?.inputSchema).toMatchObject({
      type: "object",
      required: ["operation"],
    });
    expect(tools.map((tool) => tool.name)).not.toContain("generate_image");
    expect((await buildAgentTools({ includeBrandBoard: true })).map((tool) => tool.name)).toContain(
      "create_brand_board",
    );
  });
});
