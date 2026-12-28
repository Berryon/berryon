import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode, getNodeFlowNodeSize } from "./node-flow";
import { insertNodeFlowReferenceImages } from "./node-flow-reference-insert";
import { getNodeFlowReferences } from "./node-flow-references";

const image = (id: string) => ({
  title: id,
  media: { id, url: `https://img.berryon.ai/${id}.png`, width: 900, height: 1600 },
});

test("uploads join the target's references in order without overlapping nodes", () => {
  const document = createNodeFlowDocument();
  const target = createNodeFlowNode("video", { x: 1000, y: 100 }, { id: "target" });
  const occupied = createNodeFlowNode("text", { x: 600, y: 100 }, { id: "note", text: "" });
  document.nodes = [occupied, target];
  const next = insertNodeFlowReferenceImages(document, "target", [image("a"), image("b")]);
  assert.deepEqual(
    getNodeFlowReferences(next, "target").map((reference) => reference.title),
    ["a", "b"],
  );
  assert.equal(document.nodes.length, 2);
  const boxes = next.nodes.map((node) => ({ ...node.position, ...getNodeFlowNodeSize(node) }));
  for (const [index, a] of boxes.entries())
    for (const b of boxes.slice(index + 1))
      assert.ok(
        a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y,
      );
});

test("a missing or incompatible target leaves the document alone", () => {
  const document = createNodeFlowDocument();
  document.nodes = [createNodeFlowNode("playlist", { x: 0, y: 0 }, { id: "film" })];
  assert.equal(insertNodeFlowReferenceImages(document, "gone", [image("a")]), document);
  assert.equal(insertNodeFlowReferenceImages(document, "film", [image("a")]), document);
});
