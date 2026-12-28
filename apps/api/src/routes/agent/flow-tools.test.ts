import { describe, expect, it, vi } from "vitest";
import { createMockServices } from "../../test/mocks";
import { FlowGraphSession } from "./flow-graph-session";
import { handleEditFlow, handleReadFlow } from "./flow-tools";
import type { EmitActionContext } from "./tool-execution";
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
    expect(tools.map((tool) => tool.name)).toEqual(["read_flow", "edit_flow"]);
    expect(JSON.stringify(tools)).not.toContain("oneOf");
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
});
