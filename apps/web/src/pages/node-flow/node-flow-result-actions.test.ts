import assert from "node:assert/strict";
import test from "node:test";
import type { NodeFlowDocument } from "@repo/shared";
import { createNodeFlowDocument } from "@repo/shared";
import {
  applyNodeFlowTask,
  beginNodeFlowRun,
  createNodeFlowNode,
  createNodeFlowRun,
  editIdleNodeFlow,
} from "../../lib/node-flow";
import { resizeNodeFlowNodes } from "../../lib/node-flow-editor-actions";
import { createNodeFlowHistory } from "../../lib/node-flow-history";
import { createNodeFlowResultActions } from "./node-flow-result-actions";

function harness() {
  const document = createNodeFlowDocument();
  document.nodes = [
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "owner", prompt: "Create image" }),
  ];
  const run = createNodeFlowRun(document, "owner", "00000000-0000-4000-8000-000000000001");
  let current = applyNodeFlowTask(beginNodeFlowRun(document, run), run.id, {
    id: crypto.randomUUID(),
    projectId: run.request.input.projectId,
    status: "succeeded",
    errorMessage: null,
    results: [0, 1].map((index) => ({
      mediaId: crypto.randomUUID(),
      mediaType: "image" as const,
      url: `https://img.berryon.ai/result-${index}.png`,
      width: index ? 900 : 1600,
      height: index ? 1600 : 900,
    })),
  });
  const history = createNodeFlowHistory();
  const commit = (update: (value: NodeFlowDocument) => NodeFlowDocument, group?: string) => {
    const next = editIdleNodeFlow(current, update);
    if (next === current) return false;
    history.record(current, next, group);
    current = next;
    return true;
  };
  return {
    actions: createNodeFlowResultActions(commit, () => "Image"),
    current: () => current,
    commit,
    history,
    undo: () => {
      current = history.undo(current);
      return current;
    },
    redo: () => {
      current = history.redo(current);
      return current;
    },
  };
}

test("Apply followed by automatic image load still has exactly two undo and redo steps", () => {
  const h = harness();
  const baseline = h.current();
  const result = baseline.runs[0].results[0];
  assert.equal(h.actions.applyResult("owner", baseline.runs[0].id, result.mediaId), true);
  const copy = h.current().nodes.at(-1)!;
  assert.equal(h.actions.loadImage(copy.id, copy.media!, { width: 200, height: 112 }), true);
  const calibrated = h.current();
  assert.deepEqual(calibrated.nodes.at(-1)?.imageDisplayMetadata, {
    url: result.url,
    width: 200,
    height: 112,
  });
  const empty = h.undo();
  assert.equal(empty.nodes.length, baseline.nodes.length + 1);
  assert.equal(empty.nodes.at(-1)?.media, null);
  assert.equal(empty.nodes.at(-1)?.imageDisplayMetadata, undefined);
  assert.deepEqual(h.undo(), baseline);
  assert.equal(h.history.canUndo(), false);
  assert.deepEqual(h.redo(), empty);
  assert.deepEqual(h.redo(), calibrated);
  assert.equal(h.current().runs, baseline.runs);
});

test("automatic image load after Undo preserves the pending Redo branch", () => {
  const h = harness();
  const baseline = h.current();
  assert.equal(
    h.actions.applyResult("owner", baseline.runs[0].id, baseline.nodes[0].media!.id),
    true,
  );
  const populated = h.current();
  h.undo();
  const owner = h.current().nodes[0];
  assert.equal(h.actions.loadImage(owner.id, owner.media!, { width: 200, height: 112 }), true);
  const { size } = h.current().nodes[0];
  const measured = (document: typeof baseline) => ({
    ...document,
    nodes: document.nodes.map((node) => (node.id === owner.id ? { ...node, size } : node)),
  });
  assert.equal(h.history.canRedo(), true);
  assert.deepEqual(h.redo(), measured(populated));
  assert.equal(h.undo().nodes.at(-1)?.media, null);
  assert.deepEqual(h.undo(), measured(baseline));
});

test("manual resize after automatic image load remains a separate undoable edit", () => {
  const h = harness();
  const baseline = h.current();
  h.actions.applyResult("owner", baseline.runs[0].id, baseline.nodes[0].media!.id);
  const copy = h.current().nodes.at(-1)!;
  h.actions.loadImage(copy.id, copy.media!, { width: 200, height: 112 });
  const calibrated = h.current();
  h.commit((document) =>
    resizeNodeFlowNodes(document, [{ id: copy.id, size: { width: 600, height: 300 } }]),
  );
  assert.deepEqual(h.undo(), calibrated);
  assert.equal(h.undo().nodes.at(-1)?.media, null);
  assert.deepEqual(h.undo(), baseline);
});

test("manual historical preview with image metadata retains its own Undo step", () => {
  const h = harness();
  const baseline = h.current();
  const run = baseline.runs[0];
  h.actions.applyResult("owner", run.id, baseline.nodes[0].media!.id);
  const copy = h.current().nodes.at(-1)!;
  h.actions.loadImage(copy.id, copy.media!, { width: 200, height: 112 });
  const calibrated = h.current();
  assert.equal(h.actions.previewResult("owner", run.id, run.results[1].mediaId), true);
  assert.equal(h.current().nodes[0].resultPreview?.mediaId, run.results[1].mediaId);
  assert.deepEqual(h.undo(), calibrated);
  assert.equal(h.undo().nodes.at(-1)?.media, null);
  assert.deepEqual(h.undo(), baseline);
});
