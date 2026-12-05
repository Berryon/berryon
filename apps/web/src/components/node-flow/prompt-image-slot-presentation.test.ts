import assert from "node:assert/strict";
import test from "node:test";
import type { NodeFlowReference } from "../../lib/node-flow-references";
import {
  advanceImageSlotParse,
  type ImageSlotParseState,
  resolveImageSlotBinding,
} from "./prompt-image-slot-presentation";

const image = (nodeId: string, number: number): NodeFlowReference => ({
  nodeId,
  edgeId: `edge-${nodeId}`,
  number,
  type: "image",
  title: nodeId,
  media: { id: nodeId, url: `https://example.com/${nodeId}.png` },
});
const fresh = (): ImageSlotParseState => ({
  epoch: 0,
  visible: true,
  hasImages: false,
  edited: false,
});

test("an untouched orphan binds on the first populated list, but never invents media", () => {
  const orphan = resolveImageSlotBinding(null, 0, 1, []);
  assert.equal(orphan.nodeId, null);
  const state = advanceImageSlotParse(fresh(), { visible: true, hasImages: true });
  assert.equal(state.epoch, 1);
  assert.equal(resolveImageSlotBinding(orphan, state.epoch, 1, [image("A", 1)]).nodeId, "A");
  assert.equal(resolveImageSlotBinding(null, 0, 2, [image("A", 1)]).nodeId, null);
  assert.equal(
    resolveImageSlotBinding(null, 0, 1, [{ ...image("A", 1), media: null }]).nodeId,
    null,
  );
});

test("edited orphan stays unbound on connection until reselect or an external prompt change", () => {
  const orphan = resolveImageSlotBinding(null, 0, 1, []);
  const edited = { ...fresh(), edited: true };
  const connected = advanceImageSlotParse(edited, { visible: true, hasImages: true });
  assert.equal(connected.epoch, 0);
  assert.equal(resolveImageSlotBinding(orphan, connected.epoch, 1, [image("A", 1)]), orphan);
  const hidden = advanceImageSlotParse(connected, { visible: false, hasImages: true });
  const reselected = advanceImageSlotParse(hidden, { visible: true, hasImages: true });
  assert.equal(reselected.edited, false);
  assert.equal(resolveImageSlotBinding(orphan, reselected.epoch, 1, [image("A", 1)]).nodeId, "A");
  const external = advanceImageSlotParse(connected, { visible: true, hasImages: true }, true);
  assert.equal(external.edited, false);
  assert.equal(resolveImageSlotBinding(orphan, external.epoch, 1, [image("A", 1)]).nodeId, "A");
});

test("a bound chip follows source identity through text edits, reorder and source replacement", () => {
  const bound = resolveImageSlotBinding(null, 0, 1, [image("A", 1), image("B", 2)]);
  const edited = advanceImageSlotParse(
    { ...fresh(), hasImages: true, edited: true },
    {
      visible: true,
      hasImages: true,
    },
  );
  const reordered = [image("B", 1), image("A", 2)];
  assert.equal(resolveImageSlotBinding(bound, edited.epoch, 2, reordered), bound);
  assert.equal(resolveImageSlotBinding(bound, edited.epoch, 1, [image("C", 1)]).nodeId, "A");
  // Only a fresh presentation parse may resolve that number against a new source.
  assert.equal(resolveImageSlotBinding(bound, edited.epoch + 1, 1, [image("C", 1)]).nodeId, "C");
});
