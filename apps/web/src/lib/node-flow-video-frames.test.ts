import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import { getNodeFlowReferences, type NodeFlowReference } from "./node-flow-references.ts";
import { getNodeFlowVideoFramePlan } from "./node-flow-video-frames.ts";

const mediaUrl = (id: string) => `https://img.berryon.art/${id}.png`;

/** Ordered refs: image A (order 0), audio (1), image B (2), text (unordered, so last). */
function fixture(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(
    createNodeFlowNode("text", { x: 0, y: 0 }, { id: "text-node" }),
    createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      { id: "image-a", title: "Frame A", media: { id: "a", url: mediaUrl("a") } },
    ),
    createNodeFlowNode("audio", { x: 0, y: 0 }, { id: "audio-node" }),
    createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      { id: "image-b", title: "Frame B", media: { id: "b", url: mediaUrl("b") } },
    ),
    createNodeFlowNode("video", { x: 0, y: 0 }, { id: "video" }),
  );
  document.edges.push(
    { id: "edge-text", source: "text-node", target: "video" },
    { id: "edge-a", source: "image-a", target: "video", order: 0 },
    { id: "edge-audio", source: "audio-node", target: "video", order: 1 },
    { id: "edge-b", source: "image-b", target: "video", order: 2 },
  );
  return document;
}

const references = (document = fixture()): NodeFlowReference[] =>
  getNodeFlowReferences(document, "video");
test("text and reference modes have no frame strip", () => {
  const refs = references();
  for (const mode of ["text", "reference"] as const)
    assert.deepEqual(getNodeFlowVideoFramePlan({ mode }, refs), {
      mode,
      slots: [],
      canAddFirst: false,
      canAddEnd: false,
      canSwap: false,
      maxFrames: 0,
    });
});

test("first-frame plans only the first ordered image and ignores other reference types", () => {
  const refs = references();
  assert.deepEqual(getNodeFlowVideoFramePlan({ mode: "first-frame" }, refs), {
    mode: "first-frame",
    slots: [
      { role: "first", edgeId: "edge-a", media: { id: "a", url: mediaUrl("a") }, title: "Frame A" },
    ],
    canAddFirst: false,
    canAddEnd: false,
    canSwap: false,
    maxFrames: 1,
  });
  const noImages = getNodeFlowVideoFramePlan(
    { mode: "first-frame" },
    refs.filter((reference) => reference.type !== "image"),
  );
  assert.deepEqual(noImages.slots, []);
  assert.equal(noImages.canAddFirst, true);
});

test("start-end plans first and optional end slots with next-action flags", () => {
  const refs = references();
  const empty = getNodeFlowVideoFramePlan(
    { mode: "start-end" },
    refs.filter((reference) => reference.type !== "image"),
  );
  assert.deepEqual(empty.slots, []);
  assert.equal(empty.canAddFirst, true);
  assert.equal(empty.canAddEnd, false);
  assert.equal(empty.canSwap, false);
  assert.equal(empty.maxFrames, 2);
  const prefilled = getNodeFlowVideoFramePlan(
    { mode: "start-end" },
    refs.filter((reference) => reference.edgeId !== "edge-b"),
  );
  assert.deepEqual(prefilled.slots, [
    { role: "first", edgeId: "edge-a", media: { id: "a", url: mediaUrl("a") }, title: "Frame A" },
  ]);
  assert.equal(prefilled.canAddFirst, false);
  assert.equal(prefilled.canAddEnd, true);
  assert.equal(prefilled.canSwap, false);
  const both = getNodeFlowVideoFramePlan({ mode: "start-end" }, refs);
  assert.deepEqual(
    both.slots.map((slot) => ({ role: slot.role, edgeId: slot.edgeId })),
    [
      { role: "first", edgeId: "edge-a" },
      { role: "end", edgeId: "edge-b" },
    ],
  );
  assert.equal(both.slots[1].title, "Frame B");
  assert.equal(both.canAddFirst, false);
  assert.equal(both.canAddEnd, false);
  assert.equal(both.canSwap, true);
  const extraImage: NodeFlowReference = {
    edgeId: "edge-c",
    nodeId: "image-c",
    type: "image",
    title: "Frame C",
    media: { id: "c", url: mediaUrl("c") },
    number: 3,
  };
  assert.deepEqual(
    getNodeFlowVideoFramePlan({ mode: "start-end" }, [...refs, extraImage]).slots.map(
      (slot) => slot.edgeId,
    ),
    ["edge-a", "edge-b"],
  );
});

test("an image reference without media keeps an empty slot", () => {
  const document = fixture();
  document.nodes = document.nodes.map((node) =>
    node.id === "image-b" ? { ...node, media: null } : node,
  );
  const plan = getNodeFlowVideoFramePlan(
    { mode: "start-end" },
    getNodeFlowReferences(document, "video"),
  );
  assert.equal(plan.slots[1].media, null);
  assert.equal(plan.slots[1].title, "Frame B");
});
