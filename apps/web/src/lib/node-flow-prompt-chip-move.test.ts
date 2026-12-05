import assert from "node:assert/strict";
import test from "node:test";
import { type Node as ProseMirrorNode, Schema } from "@tiptap/pm/model";
import { EditorState, NodeSelection, type Transaction } from "@tiptap/pm/state";
import { Transform } from "@tiptap/pm/transform";
import {
  moveNodeFlowPromptChip,
  type NodeFlowPromptChipMovePlan,
  planNodeFlowPromptChipMove,
} from "./node-flow-prompt-chip-move.ts";

const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "inline*", group: "block" },
    text: { group: "inline" },
    chip: {
      inline: true,
      group: "inline",
      atom: true,
      attrs: { id: { default: "" } },
    },
  },
});

function chip(id: string) {
  return schema.nodes.chip.create({ id });
}

function paragraph(...children: ProseMirrorNode[]) {
  return schema.nodes.paragraph.create(null, children);
}

function docWith(...children: ProseMirrorNode[]) {
  return schema.nodes.doc.create(null, children);
}

/** Order of inline children by stable label so moved text/chips are directly comparable. */
function inlineOrder(doc: ProseMirrorNode): string[] {
  const order: string[] = [];
  doc.descendants((node) => {
    if (node.isText) {
      order.push(`text:${node.text}`);
      return false;
    }
    if (node.type.name === "chip") order.push(`chip:${String(node.attrs.id)}`);
    return true;
  });
  return order;
}

function applyPlan(doc: ProseMirrorNode, plan: NodeFlowPromptChipMovePlan) {
  const node = doc.nodeAt(plan.from);
  assert.ok(node, "planned chip must exist");
  const tr = new Transform(doc);
  tr.delete(plan.from, plan.from + node.nodeSize);
  tr.insert(plan.insertAt, node.type.create(node.attrs, node.content, node.marks));
  return tr.doc;
}

function fakeEditor(doc: ProseMirrorNode) {
  const state = EditorState.create({ doc, schema });
  const dispatched: Transaction[] = [];
  const editor = {
    state,
    view: { dispatch: (tr: Transaction) => dispatched.push(tr) },
    commands: { focus: () => undefined },
  };
  return { editor, dispatched };
}

test("planning a first chip move earlier returns null at the inline start", () => {
  const doc = docWith(paragraph(chip("a"), chip("b")));
  assert.equal(planNodeFlowPromptChipMove(doc, 1, -1), null);
});

test("moving the first chip later swaps it with a following text node of any length", () => {
  const doc = docWith(paragraph(chip("a"), schema.text("hello"), chip("b")));
  const plan = planNodeFlowPromptChipMove(doc, 1, 1);
  assert.deepEqual(plan, { from: 1, insertAt: 6, selectionAt: 6 });
  assert.deepEqual(inlineOrder(applyPlan(doc, plan as NodeFlowPromptChipMovePlan)), [
    "text:hello",
    "chip:a",
    "chip:b",
  ]);
});

test("planning a last chip move later returns null at the inline end", () => {
  const doc = docWith(paragraph(schema.text("hi"), chip("a")));
  // Inline content starts at 1; "hi" spans 1..3, so the chip starts at 3.
  assert.equal(planNodeFlowPromptChipMove(doc, 3, 1), null);
});

test("a middle chip moves one sibling earlier with the previous node size", () => {
  const doc = docWith(paragraph(chip("a"), chip("b"), chip("c")));
  const plan = planNodeFlowPromptChipMove(doc, 2, -1);
  assert.deepEqual(plan, { from: 2, insertAt: 1, selectionAt: 1 });
  assert.deepEqual(inlineOrder(applyPlan(doc, plan as NodeFlowPromptChipMovePlan)), [
    "chip:b",
    "chip:a",
    "chip:c",
  ]);
});

test("a middle chip moves one sibling later with the following node size", () => {
  const doc = docWith(paragraph(chip("a"), chip("b"), chip("c")));
  const plan = planNodeFlowPromptChipMove(doc, 2, 1);
  assert.deepEqual(plan, { from: 2, insertAt: 3, selectionAt: 3 });
  assert.deepEqual(inlineOrder(applyPlan(doc, plan as NodeFlowPromptChipMovePlan)), [
    "chip:a",
    "chip:c",
    "chip:b",
  ]);
});

test("a chip before long text moves later to the end of that text", () => {
  const doc = docWith(paragraph(chip("a"), schema.text("0123456789")));
  const plan = planNodeFlowPromptChipMove(doc, 1, 1);
  assert.deepEqual(plan, { from: 1, insertAt: 11, selectionAt: 11 });
  assert.deepEqual(inlineOrder(applyPlan(doc, plan as NodeFlowPromptChipMovePlan)), [
    "text:0123456789",
    "chip:a",
  ]);
});

test("a chip after long text moves earlier to the start of that text", () => {
  const doc = docWith(paragraph(schema.text("hello"), chip("a")));
  const plan = planNodeFlowPromptChipMove(doc, 6, -1);
  assert.deepEqual(plan, { from: 6, insertAt: 1, selectionAt: 1 });
  assert.deepEqual(inlineOrder(applyPlan(doc, plan as NodeFlowPromptChipMovePlan)), [
    "chip:a",
    "text:hello",
  ]);
});

test("invalid positions and positions without an inline node plan nothing", () => {
  const doc = docWith(paragraph(chip("a"), chip("b")));
  for (const position of [-1, 0, 1.5, doc.content.size + 1, 99]) {
    assert.equal(planNodeFlowPromptChipMove(doc, position, -1), null, `left ${position}`);
    assert.equal(planNodeFlowPromptChipMove(doc, position, 1), null, `right ${position}`);
  }
});

test("multiple chips share deterministic positions within one document", () => {
  const doc = docWith(paragraph(chip("a"), chip("b"), chip("c")));
  assert.deepEqual(planNodeFlowPromptChipMove(doc, 1, 1), { from: 1, insertAt: 2, selectionAt: 2 });
  assert.deepEqual(planNodeFlowPromptChipMove(doc, 2, -1), {
    from: 2,
    insertAt: 1,
    selectionAt: 1,
  });
  assert.deepEqual(planNodeFlowPromptChipMove(doc, 2, 1), { from: 2, insertAt: 3, selectionAt: 3 });
  assert.deepEqual(planNodeFlowPromptChipMove(doc, 3, -1), {
    from: 3,
    insertAt: 2,
    selectionAt: 2,
  });
});

test("moveNodeFlowPromptChip dispatches one focused transaction and selects the moved chip", () => {
  const doc = docWith(paragraph(chip("a"), chip("b"), chip("c")));
  const { editor, dispatched } = fakeEditor(doc);
  assert.equal(moveNodeFlowPromptChip(editor, 2, 1), true);
  assert.equal(dispatched.length, 1);
  const tr = dispatched[0] as Transaction;
  assert.deepEqual(inlineOrder(tr.doc), ["chip:a", "chip:c", "chip:b"]);
  assert.ok(tr.selection instanceof NodeSelection);
  assert.equal(tr.selection.from, 3);
});

test("moveNodeFlowPromptChip leaves a boundary move undispatched", () => {
  const doc = docWith(paragraph(chip("a"), chip("b")));
  const { editor, dispatched } = fakeEditor(doc);
  assert.equal(moveNodeFlowPromptChip(editor, 1, -1), false);
  assert.equal(dispatched.length, 0);
});

test("moveNodeFlowPromptChip does not dispatch for a position that is not a node start", () => {
  const doc = docWith(paragraph(schema.text("hello")));
  const { editor, dispatched } = fakeEditor(doc);
  assert.equal(moveNodeFlowPromptChip(editor, 3, 1), false);
  assert.equal(dispatched.length, 0);
});
