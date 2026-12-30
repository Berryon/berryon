import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow";
import { readShotTable, snapshotShotTables } from "./node-flow-shot-view";

const at = { x: 0, y: 0 };

function document(): NodeFlowDocument {
  return {
    ...createNodeFlowDocument(),
    nodes: [
      {
        ...createNodeFlowNode("text", at, { id: "table", text: "Script" }),
        shots: {
          aspectRatio: "16:9",
          cast: [],
          shots: ["one", "two"].map((id) => ({
            id,
            scene: "Old words",
            motion: "",
            line: "Old line",
            seconds: 4,
            castIds: [],
            imageNodeId: `${id}-image`,
            videoNodeId: `${id}-clip`,
          })),
        },
      },
      createNodeFlowNode("image", at, { id: "one-image", prompt: "New words\n\nDetails" }),
      createNodeFlowNode("video", at, { id: "one-clip", prompt: "She turns" }),
    ],
    timeline: { transition: "cut", shots: [{ nodeId: "one-clip", narration: "New line" }] },
  };
}

test("a row shows its nodes when they exist and its own words when they do not", () => {
  const view = readShotTable(document(), "table");
  assert.equal(view?.shots[0]?.scene, "New words");
  assert.equal(view?.shots[0]?.line, "New line");
  assert.equal(view?.shots[1]?.scene, "Old words");
  assert.equal(view?.missing, 1);
  assert.equal(readShotTable(document(), "one-image"), null);
});

test("rows a server run is working on are locked, the others are not", () => {
  const view = readShotTable(document(), "table", new Set(["one-image"]));
  assert.equal(view?.generating, true);
  assert.equal(view?.shots[0]?.sceneLocked, true);
  assert.equal(view?.shots[0]?.motionLocked, false);
  assert.equal(view?.shots[1]?.sceneLocked, false);
});

test("a snapshot writes what the rows show into the table", () => {
  const [table] = snapshotShotTables(document()).nodes;
  assert.equal(table?.shots?.shots[0]?.scene, "New words");
  assert.equal(table?.shots?.shots[0]?.motion, "She turns");
  assert.equal(table?.shots?.shots[0]?.line, "New line");
  assert.equal(table?.shots?.shots[1]?.scene, "Old words");
});
