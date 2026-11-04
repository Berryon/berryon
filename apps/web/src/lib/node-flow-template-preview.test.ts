import assert from "node:assert/strict";
import test from "node:test";
import { type FlowTemplatePayload, PUBLIC_FLOW_TEMPLATES } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import { buildNodeFlowTemplatePreview } from "./node-flow-template-preview.ts";

function twoNodePayload(second: { x: number; y: number }): FlowTemplatePayload {
  return {
    nodes: [
      createNodeFlowNode("image", { x: 0, y: 0 }, { id: "a", title: "A" }),
      createNodeFlowNode("text", second, { id: "b", title: "B" }),
    ],
    edges: [{ id: "e", source: "a", target: "b" }],
    runs: [],
  };
}

function assertInsideViewport(values: readonly number[], max: number) {
  for (const value of values) {
    assert.ok(Number.isFinite(value));
    assert.ok(value >= 0 && value <= max + 0.001, `${value} outside 0..${max}`);
  }
}

test("template preview keeps nodes inside the viewport and connects edges", () => {
  const preview = buildNodeFlowTemplatePreview(twoNodePayload({ x: 400, y: 120 }));
  assert.equal(preview.nodes.length, 2);
  assert.equal(preview.edges.length, 1);
  assertInsideViewport(
    preview.nodes.flatMap((node) => [node.x, node.x + node.width]),
    100,
  );
  assertInsideViewport(
    preview.nodes.flatMap((node) => [node.y, node.y + node.height]),
    64,
  );
  for (const node of preview.nodes) {
    assert.ok(node.width >= 5 && node.height >= 5);
  }
  const [edge] = preview.edges;
  assert.ok(edge);
  for (const value of [edge.x1, edge.y1, edge.x2, edge.y2]) {
    assert.ok(Number.isFinite(value));
  }
});

test("template preview preserves vertical layout and centers the content", () => {
  const preview = buildNodeFlowTemplatePreview(twoNodePayload({ x: 0, y: 400 }));
  const [first, second] = preview.nodes;
  assert.ok(first && second);
  assert.ok(second.y > first.y);
  const minY = Math.min(...preview.nodes.map((node) => node.y));
  const maxY = Math.max(...preview.nodes.map((node) => node.y + node.height));
  assert.ok(minY - (64 - maxY) < 4, "content should be roughly vertically centered");
});

test("template preview clamps min-size rects inside the viewport for extreme spans", () => {
  const payload: FlowTemplatePayload = {
    nodes: [
      createNodeFlowNode("image", { x: -5000, y: -5000 }, { id: "far-a", title: "A" }),
      createNodeFlowNode("text", { x: 100000, y: 100000 }, { id: "far-b", title: "B" }),
    ],
    edges: [{ id: "e", source: "far-a", target: "far-b" }],
    runs: [],
  };
  const preview = buildNodeFlowTemplatePreview(payload);
  assert.equal(preview.nodes.length, 2);
  for (const node of preview.nodes) {
    assert.ok(node.x >= 0 && node.x + node.width <= 100.001, `x out of bounds: ${node.x}`);
    assert.ok(node.y >= 0 && node.y + node.height <= 64.001, `y out of bounds: ${node.y}`);
    assert.ok(node.width >= 5 && node.height >= 5);
  }
  const [edge] = preview.edges;
  assert.ok(edge);
  assert.ok(edge.x1 >= 0 && edge.x1 <= 100);
  assert.ok(edge.y1 >= 0 && edge.y1 <= 64);
});

test("template preview returns empty geometry for empty payloads", () => {
  assert.deepEqual(buildNodeFlowTemplatePreview({ nodes: [], edges: [] }), {
    nodes: [],
    edges: [],
  });
});

test("curated public templates produce usable preview geometry", () => {
  for (const template of PUBLIC_FLOW_TEMPLATES) {
    const preview = buildNodeFlowTemplatePreview(template.payload);
    assert.equal(preview.nodes.length, template.payload.nodes.length);
    assert.equal(preview.edges.length, template.payload.edges.length);
  }
});

test("template preview centers a single node and skips dangling edges", () => {
  const payload: FlowTemplatePayload = {
    nodes: [createNodeFlowNode("image", { x: 500, y: 500 }, { id: "only", title: "Only" })],
    edges: [{ id: "dangling", source: "only", target: "missing" }],
    runs: [],
  };
  const preview = buildNodeFlowTemplatePreview(payload);
  assert.equal(preview.nodes.length, 1);
  assert.equal(preview.edges.length, 0);
  const [node] = preview.nodes;
  assert.ok(node);
  assert.ok(Math.abs(node.x + node.width / 2 - 50) < 2);
  assert.ok(Math.abs(node.y + node.height / 2 - 32) < 2);
  assert.ok(node.x >= 0 && node.x + node.width <= 100);
  assert.ok(node.y >= 0 && node.y + node.height <= 64);
});
