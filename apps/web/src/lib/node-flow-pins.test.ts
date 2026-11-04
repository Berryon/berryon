import assert from "node:assert/strict";
import test from "node:test";
import { NODE_FLOW_PIN_COLORS, type NodeFlowNode, type NodeFlowPinColor } from "@repo/shared";
import {
  getNodeFlowPin,
  getPinnedNodeCount,
  groupNodeFlowPins,
  nextPinnedNodeId,
} from "./node-flow-pins.ts";

function node(id: string, type: NodeFlowNode["type"] = "image"): NodeFlowNode {
  return {
    id,
    type,
    position: { x: 0, y: 0 },
    title: "",
    media: null,
    draft: { prompt: "", count: 1 },
    origin: null,
  };
}

function pinned(node: NodeFlowNode, color: NodeFlowPinColor): NodeFlowNode {
  return { ...node, pin: { color } };
}

function withPin(node: NodeFlowNode, pin: unknown): NodeFlowNode {
  return { ...node, pin: pin as NodeFlowNode["pin"] };
}

test("the frozen contract exposes exactly six pin colors in order", () => {
  assert.deepEqual(
    [...NODE_FLOW_PIN_COLORS],
    ["yellow", "blue", "green", "pink", "purple", "orange"],
  );
});

test("getNodeFlowPin accepts every contract color and returns a normalized copy", () => {
  for (const color of NODE_FLOW_PIN_COLORS) {
    const source = pinned(node(`node-${color}`), color);
    const pin = getNodeFlowPin(source);
    assert.deepEqual(pin, { color });
    assert.notEqual(pin, source.pin);
  }
  const textPin = getNodeFlowPin(pinned(node("text", "text"), "green"));
  assert.deepEqual(textPin, { color: "green" });
});

test("getNodeFlowPin treats missing, null and malformed pins as unpinned", () => {
  assert.equal(getNodeFlowPin(node("plain")), null);
  assert.equal(getNodeFlowPin(withPin(node("null"), null)), null);
  assert.equal(getNodeFlowPin(withPin(node("unknown"), { color: "red" })), null);
  assert.equal(getNodeFlowPin(withPin(node("case"), { color: "Yellow" })), null);
  assert.equal(getNodeFlowPin(withPin(node("empty"), {})), null);
  assert.equal(getNodeFlowPin(withPin(node("string"), "yellow")), null);
  assert.equal(getNodeFlowPin(withPin(node("number"), 7)), null);
  assert.equal(getNodeFlowPin(null), null);
  assert.equal(getNodeFlowPin(undefined), null);
});

test("getNodeFlowPin normalizes an unknown extra field away while keeping the color", () => {
  const pin = getNodeFlowPin(withPin(node("extra"), { color: "purple", label: "later" }));
  assert.deepEqual(pin, { color: "purple" });
});

test("groupNodeFlowPins returns groups in contract color order with document-ordered ids", () => {
  const nodes = [
    pinned(node("yellow-1"), "yellow"),
    pinned(node("blue-1"), "blue"),
    pinned(node("pink-1"), "pink"),
    pinned(node("yellow-2"), "yellow"),
    node("unpinned"),
    pinned(node("orange-1"), "orange"),
  ];
  const groups = groupNodeFlowPins(nodes);
  assert.deepEqual(groups, [
    { color: "yellow", count: 2, nodeIds: ["yellow-1", "yellow-2"] },
    { color: "blue", count: 1, nodeIds: ["blue-1"] },
    { color: "pink", count: 1, nodeIds: ["pink-1"] },
    { color: "orange", count: 1, nodeIds: ["orange-1"] },
  ]);
  assert.deepEqual(
    groups.map((group) => group.color),
    NODE_FLOW_PIN_COLORS.filter((color) => ["yellow", "blue", "pink", "orange"].includes(color)),
  );
});

test("groupNodeFlowPins ignores malformed pins and handles empty input", () => {
  const nodes = [
    node("plain"),
    withPin(node("bad-color"), { color: "red" }),
    withPin(node("bad-shape"), "yellow"),
    pinned(node("valid"), "green"),
  ];
  assert.deepEqual(groupNodeFlowPins(nodes), [{ color: "green", count: 1, nodeIds: ["valid"] }]);
  assert.deepEqual(groupNodeFlowPins([]), []);
  assert.deepEqual(groupNodeFlowPins([node("only-plain")]), []);
  assert.deepEqual(groupNodeFlowPins(null), []);
});

test("groupNodeFlowPins tolerates null entries without throwing", () => {
  const nodes = [
    pinned(node("a"), "blue"),
    null as unknown as NodeFlowNode,
    pinned(node("b"), "blue"),
  ];
  assert.deepEqual(groupNodeFlowPins(nodes), [{ color: "blue", count: 2, nodeIds: ["a", "b"] }]);
});

test("nextPinnedNodeId advances within one color and wraps from the end", () => {
  const nodes = [
    pinned(node("yellow-a"), "yellow"),
    pinned(node("blue-a"), "blue"),
    pinned(node("yellow-b"), "yellow"),
    pinned(node("yellow-c"), "yellow"),
  ];
  assert.equal(nextPinnedNodeId(nodes, "yellow", "yellow-a"), "yellow-b");
  assert.equal(nextPinnedNodeId(nodes, "yellow", "yellow-b"), "yellow-c");
  assert.equal(nextPinnedNodeId(nodes, "yellow", "yellow-c"), "yellow-a");
  assert.equal(nextPinnedNodeId(nodes, "yellow"), "yellow-a");
  assert.equal(nextPinnedNodeId(nodes, "yellow", null), "yellow-a");
  assert.equal(nextPinnedNodeId(nodes, "yellow", "missing"), "yellow-a");
  assert.equal(nextPinnedNodeId(nodes, "yellow", "blue-a"), "yellow-a");
});

test("nextPinnedNodeId reports null without same-color or valid-color nodes", () => {
  const nodes = [pinned(node("yellow-a"), "yellow"), node("plain")];
  assert.equal(nextPinnedNodeId(nodes, "purple", "yellow-a"), null);
  assert.equal(nextPinnedNodeId([], "yellow"), null);
  assert.equal(nextPinnedNodeId(nodes, "red" as NodeFlowPinColor, "yellow-a"), null);
  assert.equal(nextPinnedNodeId([withPin(node("bad"), { color: "red" })], "yellow"), null);
});

test("nextPinnedNodeId returns the only node of a color regardless of afterNodeId", () => {
  const nodes = [pinned(node("only"), "green")];
  assert.equal(nextPinnedNodeId(nodes, "green"), "only");
  assert.equal(nextPinnedNodeId(nodes, "green", "only"), "only");
  assert.equal(nextPinnedNodeId(nodes, "green", "other"), "only");
});

test("getPinnedNodeCount counts valid pins only", () => {
  const nodes = [
    pinned(node("a"), "yellow"),
    pinned(node("b"), "blue"),
    node("plain"),
    withPin(node("bad"), { color: "red" }),
    withPin(node("bad-shape"), null),
  ];
  assert.equal(getPinnedNodeCount(nodes), 2);
  assert.equal(getPinnedNodeCount([]), 0);
  assert.equal(getPinnedNodeCount(null), 0);
});

test("pin helpers are pure and leave a frozen document untouched", () => {
  const yellow = pinned(node("a"), "yellow");
  const blue = pinned(node("b"), "blue");
  const plain = node("plain");
  const nodes: NodeFlowNode[] = [yellow, blue, plain];
  for (const entry of nodes) {
    if (entry.pin) Object.freeze(entry.pin);
    Object.freeze(entry);
  }
  Object.freeze(nodes);
  const snapshot = structuredClone(nodes);

  const groups = groupNodeFlowPins(nodes);
  nextPinnedNodeId(nodes, "yellow", "a");
  getPinnedNodeCount(nodes);
  getNodeFlowPin(yellow);

  assert.deepEqual(nodes, snapshot);
  assert.deepEqual(groups, [
    { color: "yellow", count: 1, nodeIds: ["a"] },
    { color: "blue", count: 1, nodeIds: ["b"] },
  ]);
  // Returned collections are fresh: mutating them cannot leak into the next call.
  groups[0]?.nodeIds.push("injected");
  assert.deepEqual(groupNodeFlowPins(nodes)[0]?.nodeIds, ["a"]);
});
