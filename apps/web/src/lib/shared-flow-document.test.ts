import assert from "node:assert/strict";
import test from "node:test";
import type { SharedFlow, SharedFlowNode } from "@repo/shared";
import { getNodeFlowNodeRect } from "./node-flow-placement";
import {
  type MeasuredMedia,
  toSharedFlowDocument,
  toSharedFlowNodes,
} from "./shared-flow-document";

const node = (id: string, type: SharedFlowNode["type"], x: number, y: number): SharedFlowNode => ({
  id,
  type,
  position: { x, y },
  title: id,
  prompt: `Secret plan for ${id}`,
  media: `media-${id}`,
  references: [],
  ...(type === "image" && { size: { width: 250, height: 444 } }),
});
const flow: SharedFlow = {
  name: "Film",
  allowCopy: false,
  nodes: [
    node("0", "image", 0, 120),
    node("1", "image", 0, 460),
    node("2", "video", 500, 120),
    node("3", "video", 500, 460),
  ],
  edges: [
    { id: "a", source: "0", target: "2" },
    { id: "b", source: "1", target: "3" },
  ],
};
const url = (media: string) => `https://api.example.com/${media}`;

test("an old overlapping build opens with real shapes and nothing on top of anything", () => {
  const rects = toSharedFlowDocument(flow, {}, url).nodes.map(getNodeFlowNodeRect);
  assert.deepEqual(
    rects.map(({ y, width, height }) => [y, width, height]),
    [
      [120, 250, 444],
      [654, 250, 444],
      [120, 250, 444],
      [654, 250, 444],
    ],
  );
});

test("the real size of a clip replaces the guess from its keyframe", () => {
  const measured = { "media-2": { width: 1280, height: 720 } };
  const { width, height } = getNodeFlowNodeRect(
    toSharedFlowDocument(flow, measured, url).nodes[2]!,
  );
  assert.deepEqual([width, height], [444, 250]);
});

test("a clip that was never made waits in the shape of its keyframe", () => {
  const planned = {
    ...flow,
    nodes: flow.nodes.map((item) => (item.id === "3" ? { ...item, media: null } : item)),
  };
  const { height } = getNodeFlowNodeRect(toSharedFlowDocument(planned, {}, url).nodes[3]!);
  assert.equal(height, 444);
});

test("cards never carry the prompt", () => {
  assert.equal(JSON.stringify(toSharedFlowDocument(flow, {}, url)).includes("Secret plan"), false);
});

test("nodes rebuilt after a picture loads stay measured, so their edges keep their anchors", () => {
  const states: MeasuredMedia[] = [{}, { "media-0": { width: 900, height: 1600 } }];
  for (const measured of states)
    for (const node of toSharedFlowNodes(
      toSharedFlowDocument(flow, measured, url),
      flow.nodes,
      "1",
    ))
      assert.deepEqual(node.measured, { width: node.width, height: node.height });
});
