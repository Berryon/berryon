import { describe, expect, it } from "vitest";
import { agentActionSchema } from "./agent";
import { flowAgentChatRequestSchema, flowAgentOperationsSchema } from "./node-flow-agent";

const id = "11111111-1111-4111-8111-111111111111";
const node = { id: "a", type: "image", revision: "r1" };
const request = {
  projectId: id,
  clientSubmissionId: id,
  message: "Build a storyboard",
  graph: { nodes: [node], edges: [], selectedNodeIds: [] },
};

describe("Flow Agent contract", () => {
  it("accepts a canvas at the document limit and rejects one beyond it", () => {
    const nodes = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ ...node, id: `n-${index}` }));
    const parse = (count: number) =>
      flowAgentChatRequestSchema.safeParse({
        ...request,
        graph: { ...request.graph, nodes: nodes(count) },
      }).success;
    expect(parse(200)).toBe(true);
    expect(parse(201)).toBe(false);
  });

  it("strips media URLs a client adds to a node", () => {
    const parsed = flowAgentChatRequestSchema.parse({
      ...request,
      graph: { ...request.graph, nodes: [{ ...node, url: "https://img.berryon.ai/a.png" }] },
    });
    expect(parsed.graph.nodes[0]).toEqual(node);
  });

  it("rejects blank messages, empty edits and unknown operations", () => {
    expect(flowAgentChatRequestSchema.safeParse({ ...request, message: "  " }).success).toBe(false);
    expect(flowAgentOperationsSchema.safeParse([]).success).toBe(false);
    expect(flowAgentOperationsSchema.safeParse([{ type: "run_node", nodeId: "a" }]).success).toBe(
      false,
    );
  });

  it("requires run identity on an edit sent to the browser", () => {
    const action = {
      _type: "edit_flow",
      runId: id,
      projectId: id,
      toolCallId: "call",
      operations: [{ type: "connect", source: "a", target: "b" }],
      expectedRevisions: {},
    };
    expect(agentActionSchema.safeParse(action).success).toBe(true);
    expect(agentActionSchema.safeParse({ ...action, runId: undefined }).success).toBe(false);
  });
});
