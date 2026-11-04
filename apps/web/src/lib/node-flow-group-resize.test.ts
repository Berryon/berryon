import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, type NodeFlowNode, nodeFlowDocumentSchema } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import {
  previewNodeFlowGroupResizeBounds,
  resizeNodeFlowGroupMembers,
} from "./node-flow-group-resize.ts";
import {
  createNodeFlowGroup,
  getNodeFlowGroupBounds,
  getNodeFlowGroupFrames,
} from "./node-flow-groups.ts";

function imageNode(id: string, x: number, y: number, width = 200, height = 100): NodeFlowNode {
  return createNodeFlowNode(
    "image",
    { x, y },
    {
      id,
      title: id,
      prompt: id,
      size: { width, height },
      media: { id: `media-${id}`, url: `https://cdn.test/${id}.png`, width: 1200, height: 630 },
    },
  );
}

function textNode(id: string, x: number, y: number, width = 200, height = 100): NodeFlowNode {
  return createNodeFlowNode("text", { x, y }, { id, title: id, text: id, size: { width, height } });
}

function documentWith(nodes: NodeFlowNode[]) {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  return document;
}

test("scaling a group scales member positions and node sizes around the content origin", () => {
  const document = documentWith([imageNode("a", 100, 100), imageNode("b", 400, 300)]);
  const created = createNodeFlowGroup(document, ["a", "b"]);
  assert.ok(created);
  const before = getNodeFlowGroupBounds(created.document, created.group, { padding: 0 });
  assert.ok(before);
  const result = resizeNodeFlowGroupMembers(created.document, created.group.id, 2, 2);
  assert.ok(result);
  assert.equal(result.changed, true);
  const a = result.document.nodes.find((node) => node.id === "a");
  const b = result.document.nodes.find((node) => node.id === "b");
  assert.deepEqual(a?.position, { x: 100, y: 100 });
  assert.deepEqual(a?.size, { width: 200, height: 100 });
  assert.deepEqual(b?.position, { x: 700, y: 500 });
  assert.deepEqual(b?.size, { width: 200, height: 100 });
  const after = getNodeFlowGroupBounds(result.document, created.group, { padding: 0 });
  assert.ok(after);
  assert.equal(after.width, 800);
  assert.equal(after.height, 500);
});

test("a 1x resize is a no-op that returns the same document", () => {
  const document = documentWith([imageNode("a", 0, 0), imageNode("b", 300, 0)]);
  const created = createNodeFlowGroup(document, ["a", "b"]);
  assert.ok(created);
  const result = resizeNodeFlowGroupMembers(created.document, created.group.id, 1, 1);
  assert.deepEqual(result, { document: created.document, changed: false });
});

test("horizontal-only scaling leaves positions y/size height untouched except rounding", () => {
  const document = documentWith([imageNode("a", 50, 70), imageNode("b", 350, 170)]);
  const created = createNodeFlowGroup(document, ["a", "b"]);
  assert.ok(created);
  const result = resizeNodeFlowGroupMembers(created.document, created.group.id, 1.5, 1);
  assert.ok(result);
  const node = result.document.nodes.find((item) => item.id === "a");
  assert.deepEqual(node?.size, { width: 200, height: 100 });
  assert.equal(node?.position.x, 50);
  assert.equal(node?.position.y, 70);
});

test("unknown group and invalid scales return null without mutating the input", () => {
  const document = documentWith([imageNode("a", 0, 0), imageNode("b", 300, 0)]);
  const created = createNodeFlowGroup(document, ["a", "b"]);
  assert.ok(created);
  const before = JSON.stringify(created.document);
  assert.equal(resizeNodeFlowGroupMembers(created.document, "missing", 2, 2), null);
  assert.equal(resizeNodeFlowGroupMembers(created.document, created.group.id, 0, 2), null);
  assert.equal(resizeNodeFlowGroupMembers(created.document, created.group.id, 2, Number.NaN), null);
  assert.equal(JSON.stringify(created.document), before);
});

test("scales are clamped to 0.25..4 and node sizes never drop below 32", () => {
  const document = documentWith([textNode("a", 0, 0, 100, 60), textNode("b", 300, 0)]);
  const created = createNodeFlowGroup(document, ["a", "b"]);
  assert.ok(created);
  const shrunk = resizeNodeFlowGroupMembers(created.document, created.group.id, 0.01, 0.01);
  assert.ok(shrunk);
  const smallest = shrunk.document.nodes.find((node) => node.id === "a");
  assert.deepEqual(smallest?.size, { width: 32, height: 32 });
  const grown = resizeNodeFlowGroupMembers(created.document, created.group.id, 100, 100);
  assert.ok(grown);
  assert.deepEqual(grown.document.nodes.find((node) => node.id === "a")?.size, {
    width: 400,
    height: 240,
  });
});

test("media nodes keep their media-calibrated size while text nodes scale their stored size", () => {
  const document = documentWith([imageNode("a", 0, 0), imageNode("b", 300, 0)]);
  const created = createNodeFlowGroup(document, ["a", "b"]);
  assert.ok(created);
  const imageResult = resizeNodeFlowGroupMembers(created.document, created.group.id, 2, 2);
  assert.ok(imageResult);
  assert.deepEqual(imageResult.document.nodes[0].size, { width: 200, height: 100 });
  const textDocument = documentWith([textNode("a", 0, 0), textNode("b", 300, 0)]);
  const textGroup = createNodeFlowGroup(textDocument, ["a", "b"]);
  assert.ok(textGroup);
  const textResult = resizeNodeFlowGroupMembers(textGroup.document, textGroup.group.id, 2, 2);
  assert.ok(textResult);
  assert.deepEqual(textResult.document.nodes[0].size, { width: 400, height: 200 });
});

test("resize keeps runs/nodes/edges identity and the result is schema valid", () => {
  const document = documentWith([imageNode("a", 0, 0), imageNode("b", 300, 0)]);
  const created = createNodeFlowGroup(document, ["a", "b"]);
  assert.ok(created);
  const result = resizeNodeFlowGroupMembers(created.document, created.group.id, 2, 3);
  assert.ok(result);
  assert.equal(result.document.runs, created.document.runs);
  assert.equal(result.document.edges, created.document.edges);
  assert.equal(nodeFlowDocumentSchema.safeParse(result.document).success, true);
  assert.equal(created.document.nodes[0].size?.width, 200);
});

test("resizing one group leaves other groups' member nodes untouched", () => {
  const document = documentWith([
    imageNode("a", 0, 0),
    imageNode("b", 300, 0),
    imageNode("c", 700, 300),
    imageNode("d", 1000, 300),
  ]);
  const first = createNodeFlowGroup(document, ["a", "b"]);
  assert.ok(first);
  const second = createNodeFlowGroup(first.document, ["c", "d"]);
  assert.ok(second);
  const result = resizeNodeFlowGroupMembers(second.document, first.group.id, 2, 2);
  assert.ok(result);
  assert.equal(result.document.nodes.find((node) => node.id === "c")?.size?.width, 200);
  assert.deepEqual(result.document.nodes.find((node) => node.id === "d")?.position, {
    x: 1000,
    y: 300,
  });
});

test("resize preview bounds reuse the committed frame geometry instead of scaling padding", () => {
  for (const nodes of [
    [imageNode("a", 100, 100), imageNode("b", 400, 300)],
    [textNode("a", 100, 100), textNode("b", 400, 300)],
  ]) {
    const document = documentWith(nodes);
    const created = createNodeFlowGroup(document, ["a", "b"]);
    assert.ok(created);
    const before = getNodeFlowGroupFrames(created.document)[0]?.bounds;
    assert.ok(before);
    const preview = previewNodeFlowGroupResizeBounds(created.document, created.group.id, 2, 2);
    assert.ok(preview);
    const resized = resizeNodeFlowGroupMembers(created.document, created.group.id, 2, 2);
    assert.ok(resized);
    const after = getNodeFlowGroupFrames(resized.document)[0]?.bounds;
    assert.ok(after);
    assert.deepEqual(preview, after);
    // The old preview scaled the padded frame, inflating the 24px padding by the scale factor.
    assert.notEqual(preview.width, before.width * 2);
    assert.notEqual(preview.height, before.height * 2);
  }
});

test("resize preview is the current frame for a 1x scale and null for unknown groups", () => {
  const document = documentWith([imageNode("a", 0, 0), imageNode("b", 300, 0)]);
  const created = createNodeFlowGroup(document, ["a", "b"]);
  assert.ok(created);
  assert.deepEqual(
    previewNodeFlowGroupResizeBounds(created.document, created.group.id, 1, 1),
    getNodeFlowGroupBounds(created.document, created.group),
  );
  assert.equal(previewNodeFlowGroupResizeBounds(created.document, "missing", 2, 2), null);
  assert.equal(previewNodeFlowGroupResizeBounds(created.document, created.group.id, 0, 2), null);
});
