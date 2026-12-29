import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, type FlowAgentOperation } from "@repo/shared";
import fc from "fast-check";
import { buildFlowAgentRunReport, prepareFlowAgentRun } from "./flow-agent-run";
import { createNodeFlowNode, createNodeFlowRun } from "./node-flow";
import { getFlowAgentNodeRevision } from "./node-flow-agent-graph";
import { applyFlowAgentOperationsToDocument } from "./node-flow-agent-plan";
import { planNodeFlowGroupExecution } from "./node-flow-group-execution";
import { syncNodeFlowVideoEdges } from "./node-flow-video-settings";

const options = {
  title: "Generate",
  billingEnabled: true,
  availableMicroUsd: 1_000_000_000,
  mode: "manual" as const,
};
const action = (nodeIds: string[], extra = {}) => ({
  toolCallId: "call",
  nodeIds,
  regenerate: false,
  expectedRevisions: {},
  ...extra,
});

function agentFilm(shots = 2) {
  const operations: FlowAgentOperation[] = [
    { type: "add_node", refId: "hero", nodeType: "image", title: "Hero", prompt: "A girl" },
  ];
  for (let shot = 1; shot <= shots; shot++)
    operations.push(
      { type: "add_node", refId: `k${shot}`, nodeType: "image", title: `Key ${shot}`, prompt: "x" },
      {
        type: "add_node",
        refId: `v${shot}`,
        nodeType: "video",
        title: `Clip ${shot}`,
        prompt: "y",
      },
      { type: "connect", source: "hero", target: `k${shot}` },
      { type: "connect", source: `k${shot}`, target: `v${shot}` },
    );
  const empty = createNodeFlowDocument();
  const { document, result } = applyFlowAgentOperationsToDocument(empty, operations);
  return { document: syncNodeFlowVideoEdges(empty, document), ids: result.idMap };
}

test("a film the Agent built can be generated in one approved request", () => {
  const { document, ids } = agentFilm();
  const prepared = prepareFlowAgentRun(document, action(Object.values(ids)), options);
  assert.ok("receipt" in prepared, "error" in prepared ? prepared.error : "");
  assert.equal(prepared.receipt.state, "awaiting_approval");
  assert.equal(prepared.receipt.nodeIds.length, 5);
  assert.equal(prepared.receipt.nodeIds[0], ids.hero);
  assert.ok((prepared.receipt.totalMicroUsd ?? 0) > 0);
});

test("a request without its missing references names them", () => {
  const { document, ids } = agentFilm(1);
  const prepared = prepareFlowAgentRun(document, action([ids.v1!]), options);
  assert.match("error" in prepared ? prepared.error : "", /Without media: Key 1/);
});

test("a node the user changed after it was read is not requested", () => {
  const { document, ids } = agentFilm(1);
  const read = getFlowAgentNodeRevision(document.nodes[0]!);
  document.nodes[0]!.draft.prompt = "User version";
  const expectedRevisions = { [ids.hero!]: read };
  const prepared = prepareFlowAgentRun(
    document,
    action([ids.hero!], { expectedRevisions }),
    options,
  );
  assert.match("error" in prepared ? prepared.error : "", /user changed Hero/);
});

test("automatic mode requires a known price and sufficient balance", () => {
  const { document, ids } = agentFilm(2);
  const total = planNodeFlowGroupExecution(document, {
    id: "all",
    title: "",
    nodeIds: Object.values(ids),
  })!.totalMicroUsd!;
  const unknownBalance = prepareFlowAgentRun(document, action(Object.values(ids)), {
    ...options,
    mode: "automatic",
    availableMicroUsd: undefined,
  });
  assert.equal("receipt" in unknownBalance && unknownBalance.receipt.state, "awaiting_approval");
  const invalid = createNodeFlowDocument();
  const node = createNodeFlowNode("image", { x: 0, y: 0 }, { id: "x", prompt: "test" });
  node.draft.image = { model: "invalid" } as never;
  invalid.nodes.push(node);
  const unknown = prepareFlowAgentRun(invalid, action(["x"]), { ...options, mode: "automatic" });
  assert.ok("receipt" in unknown);
  assert.equal(unknown.receipt.totalMicroUsd, null);
  assert.equal(unknown.receipt.state, "awaiting_approval");
  fc.assert(
    fc.property(fc.integer({ min: 0, max: total * 2 }), (availableMicroUsd) => {
      const prepared = prepareFlowAgentRun(document, action(Object.values(ids)), {
        ...options,
        mode: "automatic",
        availableMicroUsd,
      });
      assert.ok("receipt" in prepared);
      assert.equal(prepared.receipt.state === "started", availableMicroUsd >= total);
    }),
  );
});

test("finished nodes are skipped unless new results are requested", () => {
  const document = createNodeFlowDocument();
  const node = createNodeFlowNode("image", { x: 0, y: 0 }, { id: "a", title: "A", prompt: "p" });
  document.nodes.push(node);
  const project = "11111111-1111-4111-8111-111111111111";
  const url = "https://img.berryon.ai/a.png";
  const run = createNodeFlowRun(document, "a", project);
  document.runs.push({
    ...run,
    status: "succeeded",
    results: [{ mediaId: "m", mediaType: "image", url }],
  } as never);
  node.media = { id: "m", url };
  assert.match(JSON.stringify(prepareFlowAgentRun(document, action(["a"]), options)), /already/);

  const again = prepareFlowAgentRun(document, action(["a"], { regenerate: true }), options);
  assert.ok("request" in again);
  assert.equal(planNodeFlowGroupExecution(document, again.request)?.canRun, true);
  document.runs.push({
    ...run,
    id: "22222222-2222-4222-8222-222222222222",
    status: "succeeded",
    results: [{ mediaId: "m2", mediaType: "image", url }],
  } as never);
  assert.equal(planNodeFlowGroupExecution(document, again.request)?.canRun, false);
});

test("a redo the Agent started itself is still marked as one in its report", () => {
  const { document, ids } = agentFilm(1);
  for (const automaticRedo of [true, undefined]) {
    const prepared = prepareFlowAgentRun(document, action([ids.hero!], { automaticRedo }), options);
    assert.ok("request" in prepared);
    const report = buildFlowAgentRunReport(document, prepared.request, [
      { nodeId: ids.hero!, result: "succeeded" } as never,
    ]);
    assert.equal(report?.automaticRedo, automaticRedo);
  }
});
