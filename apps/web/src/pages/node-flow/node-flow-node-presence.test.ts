import assert from "node:assert/strict";
import test from "node:test";
import { getNodesBounds } from "@xyflow/react";
import { createNodeFlowNode } from "../../lib/node-flow.ts";
import {
  type CommandEditorNode,
  type EditorNode,
  retainNodeFlowExits,
  syncNodeFlowNodeDimensions,
} from "./node-flow-node-presence.ts";

function displayedNode(id = "note"): EditorNode {
  const node = createNodeFlowNode("text", { x: 30, y: 60 }, { id, text: "Keep visible briefly" });
  return { id, type: "text", position: node.position, data: { displayNode: node }, selected: true };
}

test("deleted nodes keep display data for exactly 230ms without remaining interactive", () => {
  const original = displayedNode();
  const retained = retainNodeFlowExits([original], [], 1_000, false);
  assert.equal(retained.length, 1);
  assert.equal(retained[0].data.displayNode, original.data.displayNode);
  assert.equal(retained[0].data.exiting, true);
  assert.equal(retained[0].data.exitAt, 1_230);
  assert.equal(retained[0].className, "nf-node-exiting");
  assert.equal(retained[0].selected, false);
  assert.equal(retained[0].selectable, false);
  assert.equal(retained[0].draggable, false);
  assert.equal(retained[0].connectable, false);
  assert.deepEqual(retainNodeFlowExits(retained, [], 1_230, false), []);
});

test("unrelated graph updates do not restart a pending exit", () => {
  const retained = retainNodeFlowExits([displayedNode()], [], 100, false);
  const other = displayedNode("another");
  const updated = retainNodeFlowExits(retained, [other], 250, false);
  assert.equal(updated.length, 2);
  assert.equal(updated[1].data.exitAt, 330);
});

test("undo replaces an exiting node once and cancels its expiry state", () => {
  const original = displayedNode();
  const retained = retainNodeFlowExits([original], [], 100, false);
  const restored = retainNodeFlowExits(retained, [original], 200, false);
  assert.deepEqual(restored, [original]);
  assert.equal(restored[0].data.exitAt, undefined);
  assert.equal(restored[0].data.exiting, undefined);
  assert.deepEqual(retainNodeFlowExits(restored, [original], 400, false), [original]);
});

test("reduced motion removes visual remnants immediately", () => {
  const original = displayedNode();
  assert.deepEqual(retainNodeFlowExits([original], [], 100, true), []);
  const retained = retainNodeFlowExits([original], [], 100, false);
  assert.deepEqual(retainNodeFlowExits(retained, [], 150, true), []);
});

test("uploaded image dimensions replace stale React Flow measurements as well as declared size", () => {
  const empty = createNodeFlowNode("image", { x: 30, y: 60 }, { id: "image" });
  const previous: EditorNode = {
    id: empty.id,
    type: "image",
    position: empty.position,
    width: 250,
    height: 250,
    measured: { width: 250, height: 250 },
    data: { displayNode: empty },
  };
  const uploaded = {
    ...empty,
    media: {
      id: "upload",
      url: "https://img.berryon.art/upload.png",
      width: 1200,
      height: 630,
    },
  };
  const synced = { ...previous, ...syncNodeFlowNodeDimensions(uploaded, previous) };
  const expected = { width: 476, height: 250 };
  assert.deepEqual(synced.measured, expected);
  assert.equal(getNodesBounds([synced]).width, expected.width);
  assert.equal(getNodesBounds([synced]).height, expected.height);
});

test("canonical synchronization preserves live resize measurements until resize ends", () => {
  const previous: EditorNode = {
    ...displayedNode(),
    resizing: true,
    width: 340,
    height: 280,
    measured: { width: 340, height: 280 },
  };
  const syncing = syncNodeFlowNodeDimensions(previous.data.displayNode, previous);
  assert.deepEqual(syncing, {
    width: 340,
    height: 280,
    measured: previous.measured,
  });
  const resized = { ...previous.data.displayNode, size: { width: 340, height: 280 } };
  const settled = syncNodeFlowNodeDimensions(resized, { ...previous, resizing: false });
  assert.deepEqual(settled, syncing);
});

test("closing a canvas menu removes its temporary command without an exit or canonical mutation", () => {
  const canonical = displayedNode();
  const command: CommandEditorNode = {
    id: "command-temporary",
    type: "command",
    position: { x: 1395, y: 855 },
    width: 1,
    height: 1,
    measured: { width: 1, height: 1 },
    data: {},
  };
  const restored = retainNodeFlowExits([canonical, command], [canonical], 100, false);
  assert.deepEqual(restored, [canonical]);
  assert.equal(restored[0].data.displayNode, canonical.data.displayNode);
  assert.equal(restored[0].measured, undefined);
  assert.equal(restored[0].selected, true);
});
