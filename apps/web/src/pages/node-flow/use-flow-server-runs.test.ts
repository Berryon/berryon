import assert from "node:assert/strict";
import test, { after } from "node:test";
import {
  attachFlowResults,
  compactNodeFlowRun,
  createNodeFlowDocument,
  type FlowRunView,
  planNodeFlowGroupExecution,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode, createNodeFlowRun } from "@/lib/node-flow";
import { rebaseFlowResults } from "@/lib/node-flow-save-retry";
import { ApiError, projectId, setup } from "./use-node-flow-test-harness";

const dom = installDomTestGlobals();
after(() => dom.restore());
const { flowRunPollInterval, flowRunView, getRuns } = await import("./use-flow-server-runs");

function fixture() {
  const base = createNodeFlowDocument();
  base.nodes.push(createNodeFlowNode("image", { x: 0, y: 0 }, { id: "a", prompt: "Landscape" }));
  base.nodes.push(createNodeFlowNode("text", { x: 400, y: 0 }, { id: "caption" }));
  base.groups = [{ id: "g", title: "Scenes", color: "blue", nodeIds: ["a", "caption"] }];
  const sub = createNodeFlowRun(base, "a", projectId);
  const receipt = compactNodeFlowRun({
    ...sub,
    status: "succeeded",
    taskId: sub.id,
    results: [
      { mediaId: crypto.randomUUID(), mediaType: "image", url: "https://img.berryon.ai/hills.png" },
    ],
  });
  const run: FlowRunView = {
    id: crypto.randomUUID(),
    approvalId: crypto.randomUUID(),
    groupId: "g",
    sequence: 1,
    total: 50000,
    version: 3,
    status: "completed",
    projectedRevision: 1,
    reason: null,
    steps: [
      {
        nodeId: "a",
        phase: "succeeded",
        receipt,
        attached: true,
        errorCode: null,
        charged: 50000,
        reserved: 50000,
      },
    ],
  };
  const document = { ...attachFlowResults(base, [receipt]), revision: 1 };
  assert.equal(document.runs.length, 1);
  const server = {
    list: { enabled: true, revision: 1, runs: [run] },
    updatedAt: 1,
    owned: new Set<string>(),
    read: async () => ({ name: "Test canvas", document, runs: [run] }),
  };
  return { base, document, run, server, receipt };
}

test("group status follows durable steps, including stop and a fresh plan after edits", () => {
  const { run, base, document } = fixture();
  assert.equal(flowRunView(run, planNodeFlowGroupExecution(document, "g")).phase, "completed");
  assert.equal(flowRunView(run, planNodeFlowGroupExecution(base, "g")).phase, "idle");
  run.status = "stopping";
  run.steps[0].phase = "admitted";
  const view = flowRunView(run);
  assert.equal(view.phase, "running");
  assert.deepEqual(view.activeNodeIds, ["a"]);
  assert.equal(view.completedCount, 0);
  run.steps[0].phase = "failed";
  run.status = "stopped";
  assert.equal(flowRunView(run).phase, "stopped");
  run.status = "partial";
  assert.equal(flowRunView(run).failedNodeId, "a");
  run.status = "review";
  assert.equal(flowRunView(run).phase, "changed");
});

test("only a proven result revision can be folded into a dirty editor", () => {
  const { base, run, document, receipt } = fixture();
  const local = structuredClone(base);
  local.nodes[0].position.x = 133;
  const moved = rebaseFlowResults(base, local, document, [run]);
  assert.equal(moved?.nodes[0].position.x, 133);
  assert.equal(moved?.nodes[0].origin?.runId, receipt.id);
  assert.equal(rebaseFlowResults(base, local, document, []), null);
  assert.equal(rebaseFlowResults(base, local, { ...document, revision: 2 }, [run]), null);
  const other = structuredClone(document);
  other.nodes[0].title = "Other tab";
  assert.equal(rebaseFlowResults(base, local, other, [run]), null);
  local.nodes[0].draft.prompt = "Sunset";
  const edited = rebaseFlowResults(base, local, document, [run]);
  assert.equal(edited?.nodes[0].draft.prompt, "Sunset");
  assert.equal(edited?.nodes[0].media, null);
  local.nodes = [];
  local.groups = [];
  assert.equal(rebaseFlowResults(base, local, document, [run])?.nodes.length, 0);
  const saved = run.steps[0].receipt;
  assert.equal(saved && "results" in saved && saved.results.length, 1);
});

test("a 409 against a server projection retries the local change at the new revision with one attachment", async () => {
  const { base, server, document, receipt } = fixture();
  const harness = setup({
    initialDocument: base,
    server,
    persist: async (snapshot) => {
      if (snapshot.revision === 1) throw new ApiError("conflict", 409);
    },
    readProject: async () => ({ name: "Test canvas", canvasData: document }),
  });
  harness.render().change((doc) => ({ ...doc, viewport: { ...doc.viewport, x: 123 } }));
  assert.equal(await harness.render().save(), true);
  assert.deepEqual(
    harness.snapshots.map((s) => s.revision),
    [1, 2],
  );
  assert.equal(harness.snapshots[1].viewport.x, 123);
  assert.deepEqual(
    harness.snapshots[1].runs.map((r) => r.id),
    [receipt.id],
  );
  assert.equal(harness.render().conflict, false);
  assert.equal(harness.render().dirty, false);
  harness.unmount();
});

test("a rename racing the projection keeps the chosen title and the new take", async () => {
  const { base, server, document, receipt } = fixture();
  const harness = setup({
    initialDocument: base,
    server,
    persist: async (snapshot) => {
      if (snapshot.revision === 1) throw new ApiError("conflict", 409);
    },
    readProject: async () => ({ name: "Test canvas", canvasData: document }),
  });
  assert.equal(harness.render().updateTitle("Updated group"), true);
  assert.equal(await harness.render().save(), true);
  assert.deepEqual(harness.savedTitles, ["Updated group", "Updated group"]);
  assert.equal(harness.render().title, "Updated group");
  assert.equal(harness.render().document.revision, 2);
  assert.deepEqual(
    harness.snapshots[1].runs.map((r) => r.id),
    [receipt.id],
  );
  assert.equal(harness.render().conflict, false);
  assert.equal(harness.render().dirty, false);
  harness.unmount();
});

test("readback proves a lost PATCH committed before the run finished", async () => {
  const { base, document, run, server } = fixture();
  run.projectedRevision = 2;
  document.revision = 2;
  document.viewport.x = 17;
  const harness = setup({
    initialDocument: base,
    server,
    persist: async () => {
      throw new ApiError("conflict", 409);
    },
    readProject: async () => ({ name: "Test canvas", canvasData: document }),
  });
  harness.render().change((doc) => ({ ...doc, viewport: { ...doc.viewport, x: 17 } }));
  assert.equal(await harness.render().save(), true);
  assert.equal(harness.snapshots.length, 1);
  assert.equal(harness.render().document.revision, 2);
  assert.equal(harness.render().document.runs.length, 1);
  assert.equal(harness.render().dirty, false);
  harness.unmount();
});

test("a canvas stops asking for runs when the server does not offer them", () => {
  const { runs } = fixture().server.list;
  const active = [{ ...runs[0]!, status: "active" as const }];
  assert.equal(flowRunPollInterval({ enabled: false, revision: 1, runs }), false);
  assert.equal(flowRunPollInterval({ enabled: false, revision: 1, runs: active }), 2000);
  assert.equal(flowRunPollInterval({ enabled: true, revision: 1, runs }), 10000);
  assert.equal(flowRunPollInterval(undefined), 10000);
});

test("an unexpected run list is an error instead of a broken canvas", async (t) => {
  const reply = (body: unknown, status = 200) =>
    t.mock.method(globalThis, "fetch", async () => Response.json(body, { status }));
  reply({ success: true, data: { items: [] } });
  await assert.rejects(getRuns(projectId, "owner"), /Unexpected run list/);
  reply("404 Not Found", 404);
  assert.deepEqual(await getRuns(projectId, "owner"), { enabled: false, runs: [], revision: 0 });
});

test("a temporary rate limit retains the active view and polling", () => {
  const { run } = fixture();
  run.status = "active";
  run.reason = "RATE_LIMITED";
  assert.equal(flowRunPollInterval({ enabled: true, revision: 1, runs: [run] }), 2000);
  run.steps[0].phase = "prepared";
  assert.equal(flowRunView(run).phase, "running");
  assert.deepEqual(flowRunView(run), flowRunView({ ...run, reason: null }));
});
