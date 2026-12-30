import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow";
import { copyNodeFlowSelection } from "./node-flow-editor-actions";
import { applyNodeFlowTemplate, extractNodeFlowTemplate } from "./node-flow-template";

function linkedDocument() {
  const at = { x: 0, y: 0 };
  const table = {
    ...createNodeFlowNode("text", at, { id: "table", text: "Script" }),
    shots: {
      aspectRatio: "16:9" as const,
      cast: [{ id: "c", name: "Lin", look: "", nodeId: "lin" }],
      shots: [
        {
          id: "s",
          scene: "A",
          motion: "",
          line: "",
          seconds: 4,
          castIds: ["c"],
          imageNodeId: "image",
          videoNodeId: "video",
        },
      ],
    },
  };
  return {
    ...createNodeFlowDocument(),
    nodes: [
      table,
      createNodeFlowNode("image", at, { id: "lin" }),
      createNodeFlowNode("image", at, { id: "image" }),
      createNodeFlowNode("video", at, { id: "video" }),
    ],
  };
}

test("a copied table points at the nodes copied with it, never at the originals", () => {
  const source = linkedDocument();
  const { document, nodeIds } = copyNodeFlowSelection(source, source, ["table", "image"]);
  const [table, image] = nodeIds;
  const copy = document.nodes.find((node) => node.id === table)?.shots;
  assert.equal(copy?.shots[0]?.imageNodeId, image);
  assert.equal(copy?.shots[0]?.videoNodeId, undefined);
  assert.equal(copy?.cast[0]?.nodeId, undefined);
  assert.equal(source.nodes[0]?.shots?.shots[0]?.videoNodeId, "video");
});

test("a template keeps the links inside it", () => {
  const source = linkedDocument();
  const payload = extractNodeFlowTemplate(source, ["table", "lin", "video"]);
  const { document } = applyNodeFlowTemplate(createNodeFlowDocument(), payload, { x: 0, y: 0 });
  const ids = new Set(document.nodes.map((node) => node.id));
  const copy = document.nodes.find((node) => node.shots)?.shots;
  assert.ok(ids.has(copy?.cast[0]?.nodeId as string));
  assert.ok(ids.has(copy?.shots[0]?.videoNodeId as string));
  assert.equal(copy?.shots[0]?.imageNodeId, undefined);
});
