import { describe, expect, it, vi } from "vitest";
import { createMockServices } from "../../test/mocks";
import { FlowGraphSession } from "./flow-graph-session";
import { FlowMediaViews } from "./flow-media-views";
import {
  flowRunNotice,
  flowRunReply,
  handleEditFlow,
  handleEditMedia,
  handleInspectMedia,
  handleReadFlow,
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
  it("offers only free tools with schemas that avoid nested unions", async () => {
    const tools = await buildFlowAgentTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      "read_flow",
      "inspect_media",
      "list_models",
      "edit_flow",
      "run_nodes",
      "edit_media",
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
    expect(flowRunReply("确认后就开始。", "started", "生成镜头")).toContain("自动预算");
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
