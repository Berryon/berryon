import { agentActionSchema, type FlowAgentGraph, type NodeFlowVoice } from "@repo/shared";
import { describe, expect, it, vi } from "vitest";
import { createMockServices } from "../../test/mocks";
import { FlowGraphSession } from "./flow-graph-session";
import { FlowMediaViews } from "./flow-media-views";
import {
  flowRunNotice,
  flowRunReply,
  handleEditFilm,
  handleEditFlow,
  handleEditMedia,
  handleInspectMedia,
  handleReadFlow,
  handleRequestFilmAudio,
  handleRunNodes,
} from "./flow-tools";
import type { EmitActionContext } from "./tool-execution";
import { createAgentToolSearchState } from "./tool-search";
import { buildFlowAgentTools } from "./tools";

function setup() {
  const ctx: EmitActionContext = {
    aiService: createMockServices().aiService,
    runId: "run",
    userId: "user",
    projectId: "project",
    toolResultTexts: [],
    flowGraph: new FlowGraphSession({
      nodes: [{ id: "real-id", type: "image", title: "Shot 1", revision: "r1" }],
      edges: [],
      selectedNodeIds: [],
    }),
  };
  const writeSSE = vi.fn(async (_event: { event: string; data: string }) => undefined);
  const edit = (...operations: unknown[]) =>
    handleEditFlow(
      { toolUseId: "call", name: "edit_flow", input: { operations } },
      { writeSSE },
      ctx,
    );
  return { ctx, writeSSE, edit };
}

describe("flow tools", () => {
  it("offers canvas tools with schemas that avoid nested unions", async () => {
    const tools = await buildFlowAgentTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      "read_flow",
      "inspect_media",
      "list_models",
      "edit_flow",
      "run_nodes",
      "edit_media",
      "edit_film",
      "request_film_audio",
    ]);
    expect(JSON.stringify(tools)).not.toContain("oneOf");
  });

  it("offers every tool from the first step", async () => {
    const requestToolNames = (await buildFlowAgentTools()).map((tool) => tool.name);
    const search = createAgentToolSearchState({
      requestToolNames,
      includeAskUser: false,
      includeNativeSkills: false,
    });
    expect(search.enabled).toBe(false);
  });

  it("sends real ids to the browser and drops null fields", async () => {
    const { writeSSE, edit } = setup();
    const status = await edit({ type: "update_node", nodeId: "n1", title: "Opening", text: null });
    expect(status).toEqual({ status: "dispatched" });
    expect(JSON.parse(writeSSE.mock.calls[0]![0].data)).toMatchObject({
      _type: "edit_flow",
      toolCallId: "call",
      operations: [{ type: "update_node", nodeId: "real-id", title: "Opening" }],
      expectedRevisions: { "real-id": "r1" },
    });
  });

  it.each([
    [{ type: "connect", source: "n1" }, "operations.0.target"],
    [{ type: "update_node", nodeId: "n7", title: "X" }, "Unknown node"],
    [{ type: "add_node", refId: "x", nodeType: "text", column: 40 }, "operations.0.column"],
  ])("explains %o to the model without touching the canvas", async (operation, reason) => {
    const { ctx, writeSSE, edit } = setup();
    expect(await edit(operation)).toMatchObject({ status: "error" });
    expect(ctx.toolResultTexts[0]?.text).toContain(reason);
    expect(writeSSE).not.toHaveBeenCalled();
  });

  it("reports a read that matches nothing as an error", async () => {
    const { ctx, writeSSE } = setup();
    const read = (nodeId: string) =>
      handleReadFlow(
        { toolUseId: "read", name: "read_flow", input: { nodeIds: [nodeId] } },
        { writeSSE },
        ctx,
      );
    expect(await read("n1")).toEqual({ status: "success" });
    expect(await read("real-id")).toMatchObject({ status: "error" });
  });

  it("shows pictures it can open and says why it cannot show the rest", async () => {
    const { ctx, writeSSE } = setup();
    const mediaUrl = "https://img.berryon.ai/a.png";
    ctx.flowGraph = new FlowGraphSession({
      nodes: [
        { id: "a", type: "image", mediaUrl, revision: "r1" },
        { id: "b", type: "video", revision: "r2" },
        { id: "c", type: "audio", mediaUrl, revision: "r3" },
      ],
      edges: [],
      selectedNodeIds: [],
    });
    ctx.flowMedia = new FlowMediaViews(async () => Buffer.from("x"));
    const inspect = (...nodeIds: string[]) =>
      handleInspectMedia(
        { toolUseId: "look", name: "inspect_media", input: { nodeIds } },
        { writeSSE },
        ctx,
      );
    expect(await inspect("n1", "n2", "n3", "n8")).toEqual({ status: "success" });
    const text = ctx.toolResultTexts[0]?.text ?? "";
    expect(text).toContain("n1: shown below.");
    expect(text).toContain("n2: has no media yet.");
    expect(text).toContain("n3: is not visual (audio)");
    expect(text).toContain("n8: no such node.");
    expect(text).not.toContain("https://");
    expect(await inspect("n2")).toMatchObject({ status: "error" });
  });

  it("lets the Agent redo a node on its own once", async () => {
    const graph = {
      nodes: [
        { id: "a", type: "image" as const, revision: "r1" },
        { id: "b", type: "image" as const, revision: "r2" },
      ],
      edges: [],
      selectedNodeIds: [],
    };
    const report = (automaticRedo: boolean) => ({
      type: "flow_run" as const,
      ...(automaticRedo && { automaticRedo }),
      nodes: [{ nodeId: "a", title: "", result: "succeeded" as const }],
    });
    const asked = new FlowGraphSession(graph).resolveRun(["n1"], true);
    expect(asked).not.toHaveProperty("automaticRedo");
    const first = new FlowGraphSession(graph, report(false)).resolveRun(["n1"], true);
    expect(first).toMatchObject({ automaticRedo: true, nodeIds: ["a"] });
    const session = new FlowGraphSession(graph, report(true));
    expect(session.resolveRun(["n1"], true)).toMatchObject({ error: expect.any(String) });
    expect(session.resolveRun(["n2"], false)).toMatchObject({ nodeIds: ["b"] });
  });

  it("requests runnable nodes only and never claims they were generated", async () => {
    const { ctx, writeSSE } = setup();
    ctx.flowGraph = new FlowGraphSession({
      nodes: [
        { id: "image-id", type: "image", title: "Shot 1", revision: "r1" },
        { id: "text-id", type: "text", title: "Script", revision: "r2" },
      ],
      edges: [],
      selectedNodeIds: [],
    });
    const run = (nodeIds: string[], toolUseId: string) =>
      handleRunNodes(
        { toolUseId, name: "run_nodes", input: { nodeIds, regenerate: null, followUp: null } },
        { writeSSE },
        ctx,
      );
    expect(await run(["n2"], "text")).toMatchObject({ status: "error" });
    expect(writeSSE).not.toHaveBeenCalled();
    expect(await run(["n1", "n1"], "image")).toEqual({ status: "dispatched" });
    expect(JSON.parse(writeSSE.mock.calls[0]![0].data)).toMatchObject({
      _type: "request_flow_run",
      nodeIds: ["image-id"],
      regenerate: false,
      expectedRevisions: { "image-id": "r1" },
    });
    for (const state of ["awaiting_approval", "started"] as const)
      for (const language of ["生成镜头", "Run it"])
        for (const media of [false, true]) {
          const notice = flowRunNotice(state, language, media);
          expect(notice).not.toMatch(/\$|\d|Shot|n1/);
          expect(/[\u4e00-\u9fff]/.test(notice)).toBe(language === "生成镜头");
        }
    expect(flowRunNotice("awaiting_approval", "生成镜头")).toBe("确认后就开始生成。");
    const reply = (note: unknown, language: string, state = "awaiting_approval" as const) =>
      flowRunReply(note, state, language);
    expect(reply("已搭好 3 个镜头。", "生成镜头")).toBe("已搭好 3 个镜头。\n\n确认后就开始生成。");
    expect(reply("已确认模型可用。", "生成镜头")).toContain("\n\n确认后就开始生成。");
    expect(reply("搭好了，你确认后我就开始。", "生成镜头")).toBe("搭好了，你确认后我就开始。");
    expect(reply("Ready. It starts once you approve.", "Run it")).toBe(
      "Ready. It starts once you approve.",
    );
    expect(reply(null, "Run it")).toBe("Generation starts once you approve.");
    expect(flowRunReply("确认后就开始。", "started", "生成镜头")).toBe("已开始生成。");
  });
});

it("proposes independent media edits together and refuses missing, manual and wrong-type edits", async () => {
  const { ctx, writeSSE } = setup();
  const mediaUrl = "https://img.berryon.ai/source";
  ctx.flowGraph = new FlowGraphSession({
    nodes: [
      { id: "image", type: "image", revision: "1", mediaUrl },
      { id: "clip", type: "video", revision: "2", mediaUrl },
      { id: "empty", type: "image", revision: "3" },
      { id: "text", type: "text", revision: "4" },
    ],
    edges: [],
    selectedNodeIds: [],
  });
  const submit = (...edits: unknown[]) =>
    handleEditMedia(
      { name: "edit_media", toolUseId: "call", input: { edits, followUp: null } },
      { writeSSE },
      ctx,
    );
  for (const [nodeId, operation, reason] of [
    ["n1", "erase", "mask"],
    ["n1", "extend", "Images:"],
    ["n2", "angle", "Videos:"],
    ["n3", "upscale", "no media"],
    ["n4", "upscale", "text"],
    ["n9", "edit", "Unknown"],
  ]) {
    expect(await submit({ nodeId, operation })).toMatchObject({ status: "error" });
    expect(ctx.toolResultTexts.at(-1)?.text).toContain(reason);
  }
  expect(writeSSE).not.toHaveBeenCalled();
  expect(
    await submit(
      { nodeId: "n1", operation: "turnaround", factor: null },
      { nodeId: "n2", operation: "extend", seconds: 5 },
    ),
  ).toEqual({ status: "dispatched" });
  expect(JSON.parse(writeSSE.mock.calls[0]![0].data)).toMatchObject({
    _type: "request_flow_media",
    edits: [
      { nodeId: "image", operation: "turnaround" },
      { nodeId: "clip", operation: "extend", seconds: 5 },
    ],
    expectedRevisions: { image: "1", clip: "2" },
  });
});

function filmTools(voice?: NodeFlowVoice) {
  const { ctx, writeSSE } = setup();
  ctx.runId = crypto.randomUUID();
  ctx.projectId = crypto.randomUUID();
  const nodes: FlowAgentGraph["nodes"] = ["intro", "boat", "dock", "outro"].map((id) => ({
    id,
    type: "video",
    revision: "r",
    mediaUrl: "https://img.berryon.ai/clip",
  }));
  const graph: FlowAgentGraph = {
    nodes,
    edges: [],
    selectedNodeIds: [],
    film: {
      revision: "cut1",
      transition: "cut",
      captions: true,
      musicVolume: 0.5,
      shotAudioVolume: 0.2,
      duckMusic: true,
      music: "Warm piano",
      voice,
      shots: nodes
        .slice(0, 3)
        .map(({ id }) => ({ nodeId: id, trimStart: 1, trimEnd: 5.1, sourceSeconds: 6 })),
    },
  };
  const record = vi.fn(async () => {});
  ctx.flowGraph = new FlowGraphSession(graph, undefined, record);
  const call = (name: "edit_film" | "request_film_audio", input: Record<string, unknown>) =>
    (name === "edit_film" ? handleEditFilm : handleRequestFilmAudio)(
      { name, input, toolUseId: "call" },
      { writeSSE },
      ctx,
    );
  const last = () => agentActionSchema.parse(JSON.parse(writeSSE.mock.calls.at(-1)![0].data));
  return { ctx, graph, call, last, writeSSE, record };
}

describe("film tools", () => {
  it("expands only the changed shot, preserving omitted shots and zero volume", async () => {
    const { call, last, record } = filmTools();
    await call("edit_film", {
      shots: [{ shot: "n2", end: 4, start: null, narration: "Harbor" }],
      transition: "fade",
      captions: false,
      musicVolume: 25,
      originalSoundVolume: 0,
      duckMusic: false,
      removeVoice: ["n3"],
    });
    expect(last()).toMatchObject({
      _type: "edit_film",
      expectedRevision: "cut1",
      edit: {
        shots: [
          { nodeId: "intro" },
          { nodeId: "boat", trimEnd: 4, narration: "Harbor" },
          { nodeId: "dock" },
        ],
        transition: "fade",
        captions: false,
        musicVolume: 0.25,
        shotAudioVolume: 0,
        duckMusic: false,
        removeVoice: ["dock"],
      },
    });
    expect(record).not.toHaveBeenCalled();
  });

  it("leaves the music level alone while the film has no music", async () => {
    const { call, graph, last } = filmTools();
    delete graph.film?.music;
    await call("edit_film", { musicVolume: 0, originalSoundVolume: 20 });
    expect(last()).toMatchObject({ edit: { shotAudioVolume: 0.2 } });
    expect(last()).not.toHaveProperty("edit.musicVolume");
  });

  it("rewrites livestream comments and the host of a shot", async () => {
    const { call, last } = filmTools();
    await call("edit_film", {
      livestream: { host: "Printer", note: null },
      shots: [
        {
          shot: "n2",
          comments: [{ kind: "gift", at: 2, name: "Paper", text: "jam", icon: null, count: 9 }],
        },
      ],
    });
    expect(last()).toMatchObject({
      edit: {
        live: { host: "Printer" },
        shots: [
          { nodeId: "intro" },
          {
            nodeId: "boat",
            comments: [{ kind: "gift", at: 2, name: "Paper", text: "jam", count: 9 }],
          },
          { nodeId: "dock" },
        ],
      },
    });
    expect(last()).not.toHaveProperty("edit.live.note");
  });

  it("removes only explicit shots and can reorder or add finished videos", async () => {
    const { call, last } = filmTools();
    await call("edit_film", { removeShots: ["n2"] });
    expect(last()).toMatchObject({ edit: { shots: [{ nodeId: "intro" }, { nodeId: "dock" }] } });
    await call("edit_film", {
      removeShots: ["n1"],
      shots: [{ shot: "n3" }, { shot: "n4" }, { shot: "n2" }],
    });
    expect(last()).toMatchObject({
      edit: { shots: [{ nodeId: "dock" }, { nodeId: "outro" }, { nodeId: "boat" }] },
    });
  });

  it.each([
    [{ shots: [{ shot: "n2", end: 6.1 }] }, "0–6 s"],
    [{ shots: [{ shot: "n2", start: -1 }] }, "0–6 s"],
    [{ shots: [{ shot: "n2", end: 1 }] }, "after start"],
    [{ shots: [{ shot: "n2", start: 5.2 }] }, "after start"],
    [{ shots: [{ shot: "n2" }, { shot: "n2" }] }, "twice"],
    [{ shots: [{ shot: "n7" }] }, "Unknown shot"],
    [{ removeVoice: ["n4"] }, "Unknown shot"],
    [{ removeShots: ["n2"], shots: [{ shot: "n2" }] }, "never both"],
    [{ removeShots: ["n1", "n2", "n3"] }, "at least one"],
    [{ shots: [{ shot: "n4" }] }, "all retained"],
    [{ shots: [{ shot: "n2" }, { shot: "n1" }] }, "new order"],
    [{ removeVoice: ["n1"], removeShots: ["n1"] }, "kept in the film"],
  ])("rejects %o without dispatch", async (input, reason) => {
    const { call, writeSSE } = filmTools();
    expect(await call("edit_film", input)).toMatchObject({
      status: "error",
      error: expect.stringContaining(reason),
    });
    expect(writeSSE).not.toHaveBeenCalled();
  });

  it("names missing clips before either action", async () => {
    const { ctx, call, writeSSE } = filmTools();
    ctx.flowGraph = new FlowGraphSession({
      nodes: [{ id: "boat", type: "video", title: "The harbor", revision: "r" }],
      edges: [],
      selectedNodeIds: [],
    });
    for (const name of ["edit_film", "request_film_audio"] as const)
      expect(await call(name, {})).toMatchObject({
        status: "error",
        error: expect.stringContaining("The harbor"),
      });
    expect(writeSSE).not.toHaveBeenCalled();
  });

  it("records before dispatch, keeps an existing voice and sends only changed lines", async () => {
    const voice = { model: "kokoro", voiceId: "af_bella", speed: 0.8 } as const;
    const { call, last, record, writeSSE } = filmTools(voice);
    for (const text of ["Hello", "Goodbye"]) {
      await call("request_film_audio", {
        lines: [{ shot: "n2", text }],
        voice: null,
        speed: null,
        music: null,
        followUp: "  Check it  ",
      });
      expect(last()).toMatchObject({
        expectedRevision: "cut1",
        lines: [{ nodeId: "boat", text }],
        voice,
        followUp: "Check it",
      });
      expect(last()).not.toHaveProperty("music");
      expect(record).toHaveBeenLastCalledWith(last());
    }
    expect(record.mock.invocationCallOrder[0]).toBeLessThan(writeSSE.mock.invocationCallOrder[0]!);
  });

  it("uses the default voice and rounds up or bounds the music length", async () => {
    const { ctx, graph, call, last } = filmTools();
    const music = { description: "Soft strings" };
    await call("request_film_audio", { lines: [{ shot: "n1", text: "Go" }], music });
    expect(last()).toMatchObject({
      voice: { model: "minimax-speech-2.8", voiceId: "Calm_Woman", speed: 1 },
      music: { ...music, durationSeconds: 13, instrumental: true },
    });
    for (const [length, durationSeconds] of [
      [5, 10],
      [240, 180],
    ]) {
      const film = {
        ...graph.film!,
        shots: [{ nodeId: "boat", trimStart: 0, trimEnd: length, sourceSeconds: length }],
      };
      ctx.flowGraph!.update({ graph: { ...graph, film }, created: {} });
      await call("request_film_audio", { music });
      expect(last()).toMatchObject({ lines: [], music: { durationSeconds } });
      expect(last()).not.toHaveProperty("voice");
    }
  });

  it("refuses unknown or duplicate lines and invalid voice or music settings", async () => {
    const { call, record, writeSSE } = filmTools();
    const line = { shot: "n1", text: "Hi" };
    for (const input of [
      { lines: [{ ...line, shot: "n8" }] },
      { lines: [line, line] },
      { lines: [line], voice: "unknown" },
      { lines: [line], speed: 2 },
      { music: { description: "Pop", seconds: 9 } },
      {},
    ])
      expect(await call("request_film_audio", input)).toMatchObject({ status: "error" });
    expect(record).not.toHaveBeenCalled();
    expect(writeSSE).not.toHaveBeenCalled();
  });
});
