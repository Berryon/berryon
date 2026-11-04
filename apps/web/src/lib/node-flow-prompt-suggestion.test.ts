import assert from "node:assert/strict";
import test from "node:test";
import type { NodeFlowPromptPart } from "@repo/shared";
import type { Editor } from "@tiptap/core";
import { history, redo, undo } from "@tiptap/pm/history";
import { Schema } from "@tiptap/pm/model";
import {
  AllSelection,
  EditorState,
  Plugin,
  TextSelection,
  type Transaction,
} from "@tiptap/pm/state";
import {
  createPromptMentionCancellation,
  createPromptSyncTransaction,
  documentToPromptParts,
  MAX_PROMPT_LENGTH,
  previewPromptTransaction,
  promptPartsToDocument,
  promptTransactionWithinCapacity,
} from "./node-flow-prompt-document";
import { createPromptSuggestionPlugin, promptSuggestionKey } from "./node-flow-prompt-suggestion";
import type { NodeFlowReference } from "./node-flow-references";

const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "inline*", group: "block" },
    text: { group: "inline" },
    hardBreak: { inline: true, group: "inline" },
    nodeFlowReference: { inline: true, group: "inline", atom: true, attrs: { nodeId: {} } },
    nodeFlowAsset: {
      inline: true,
      group: "inline",
      atom: true,
      attrs: { assetId: {}, title: {}, media: {}, previewUrl: { default: undefined } },
    },
  },
});
const image: NodeFlowReference = {
  edgeId: "edge",
  nodeId: "image",
  type: "image",
  title: "Image",
  number: 1,
  media: { id: "image", url: "https://img.berryon.art/image.png" },
};

// Exercise the actual suggestion/capacity plugins and PM history without mounting an EditorView.
function harness(prompt = "", parts?: NodeFlowPromptPart[]) {
  let ready = true;
  let focused = true;
  let editable = true;
  let state: EditorState;
  let references = [image];
  let commit = true;
  const saved: NodeFlowPromptPart[][] = [];
  const editor = {
    view: { composing: false },
    get state() {
      return state;
    },
    get isEditable() {
      return editable;
    },
    get isFocused() {
      return focused;
    },
  } as Editor;
  const suggestion = createPromptSuggestionPlugin(editor, { ready: () => ready, onChange() {} });
  state = EditorState.create({
    schema,
    doc: schema.nodeFromJSON(promptPartsToDocument(prompt, parts)),
    plugins: [
      history(),
      suggestion,
      new Plugin({
        filterTransaction: (transaction) =>
          promptTransactionWithinCapacity(transaction, references),
      }),
    ],
  });
  const dispatch = (transaction: Transaction) => {
    const candidate = previewPromptTransaction(state, transaction);
    if (!candidate && transaction.docChanged) return false;
    if (candidate && !transaction.getMeta("preventUpdate")) {
      if (!commit) return false;
      saved.push(documentToPromptParts(candidate.doc.toJSON()));
    }
    state = state.applyTransaction(transaction).state;
    return true;
  };
  return {
    get state() {
      return state;
    },
    get suggestion() {
      return promptSuggestionKey.getState(state);
    },
    saved,
    dispatch,
    setReady(value: boolean) {
      ready = value;
    },
    setFocused(value: boolean) {
      focused = value;
    },
    setEditable(value: boolean) {
      editable = value;
    },
    setCommit(value: boolean) {
      commit = value;
    },
    removeReferences() {
      references = [];
    },
    select(from: number, to = from) {
      dispatch(state.tr.setSelection(TextSelection.create(state.doc, from, to)));
    },
    choose(time: number) {
      const range = promptSuggestionKey.getState(state).range;
      return dispatch(
        state.tr
          .replaceWith(range.from, range.to, [
            schema.nodes.nodeFlowReference.create({ nodeId: "image" }),
            schema.text(" "),
          ])
          .setTime(time),
      );
    },
    cancel(time: number) {
      const cancellation = createPromptMentionCancellation(
        state,
        promptSuggestionKey.getState(state).range,
      );
      assert.ok(cancellation);
      assert.equal(cancellation.getMeta("addToHistory"), undefined);
      return dispatch(cancellation.setTime(time));
    },
    undo() {
      return undo(state, dispatch);
    },
    redo() {
      return redo(state, dispatch);
    },
  };
}

test("slow selection undo restores persisted @ and suggestion; normal cancellation clears redo", () => {
  const h = harness("old@ text");
  h.select(10);
  assert.ok(h.dispatch(h.state.tr.insertText("@").setTime(1000)));
  assert.equal(h.state.doc.textContent, "old@ text@");
  assert.deepEqual(h.saved.at(-1), [{ type: "text", text: "old@ text@" }]);
  assert.equal(h.suggestion.active, true);
  assert.ok(h.choose(1650));
  assert.equal(h.suggestion.active, false);
  assert.ok(h.undo());
  assert.equal(h.state.doc.textContent, "old@ text@");
  assert.equal(h.suggestion.active, true);
  assert.ok(h.cancel(2400));
  assert.equal(h.state.doc.textContent, "old@ text");
  assert.equal(h.suggestion.active, false);
  assert.equal(h.redo(), false);
  assert.ok(h.undo());
  assert.equal(h.state.doc.textContent, "old@ text@");
  assert.equal(h.suggestion.active, true);
  // Search input focus does not disable an already active PM suggestion/history.
  h.setFocused(false);
  assert.ok(h.undo());
  assert.equal(h.state.doc.textContent, "old@ text");
  assert.equal(h.suggestion.active, false);
});

test("fast @ and candidate selection retain the default 500ms history grouping", () => {
  const h = harness("old");
  h.select(4);
  h.dispatch(h.state.tr.insertText("@").setTime(1000));
  assert.ok(h.choose(1100));
  assert.ok(h.undo());
  assert.equal(h.state.doc.textContent, "old");
  assert.equal(h.suggestion.active, false);
  assert.ok(h.redo());
  assert.deepEqual(documentToPromptParts(h.state.doc.toJSON()), [
    { type: "text", text: "old" },
    { type: "reference", nodeId: "image" },
    { type: "text", text: " " },
  ]);
});

test("AllSelection replaces the full 12000-character prompt before selecting a chip", () => {
  const h = harness("x".repeat(MAX_PROMPT_LENGTH));
  h.dispatch(h.state.tr.setSelection(new AllSelection(h.state.doc)));
  assert.ok(h.dispatch(h.state.tr.insertText("@").setTime(1000)));
  assert.equal(h.state.doc.childCount, 1);
  assert.equal(h.state.doc.textContent, "@");
  assert.deepEqual(h.saved.at(-1), [{ type: "text", text: "@" }]);
  assert.ok(h.choose(1650));
  assert.ok(h.undo());
  assert.equal(h.state.doc.textContent, "@");
  assert.equal(h.suggestion.active, true);
  h.setFocused(false);
  assert.ok(h.undo());
  assert.equal(h.state.doc.textContent, "x".repeat(MAX_PROMPT_LENGTH));
  assert.ok(h.state.selection instanceof AllSelection);
  assert.equal(h.suggestion.active, false);
});

test("capacity and graph rejection preserve document, selection and undo without marker exemptions", () => {
  const full = harness("x".repeat(MAX_PROMPT_LENGTH));
  full.select(MAX_PROMPT_LENGTH + 1);
  const original = full.state;
  assert.equal(full.dispatch(full.state.tr.insertText("@")), false);
  assert.equal(full.state, original);
  assert.equal(full.saved.length, 0);
  assert.equal(full.suggestion.active, false);
  assert.equal(full.undo(), false);

  const h = harness("before");
  h.select(2, 5);
  h.setCommit(false);
  const accepted = h.state;
  assert.equal(h.dispatch(h.state.tr.insertText("@")), false);
  assert.equal(h.state, accepted);
  assert.equal(h.undo(), false);
  h.setCommit(true);
  h.dispatch(h.state.tr.insertText("@").setTime(1000));
  const withAt = h.state;
  h.setCommit(false);
  assert.equal(h.choose(1650), false);
  assert.equal(h.state, withAt);
  assert.equal(h.suggestion.active, true);
  assert.equal(h.cancel(2000), false);
  assert.equal(h.state, withAt);
  assert.equal(h.suggestion.active, true);
  h.setCommit(true);
  assert.ok(h.undo());
  assert.equal(h.state.doc.textContent, "before");
});

test("suggestion uses source initialization, focus and selection guards instead of origin tracking", () => {
  const h = harness("@");
  h.setReady(false);
  h.select(2);
  assert.equal(h.suggestion.active, false);
  h.setReady(true);
  h.setFocused(false);
  h.select(2);
  assert.equal(h.suggestion.active, false);
  h.setFocused(true);
  h.select(2);
  assert.equal(h.suggestion.active, true);
  h.select(1, 2);
  assert.equal(h.suggestion.active, false);
  h.setEditable(false);
  h.select(2);
  assert.equal(h.suggestion.active, false);
  assert.equal(createPromptMentionCancellation(h.state, { from: 2, to: 3 }), null);
});

test("duplicate references and external attachment cleanup keep normal text undo valid", () => {
  const h = harness("original");
  h.select(9);
  h.dispatch(h.state.tr.insertText("@").setTime(1000));
  h.choose(1650);
  h.dispatch(h.state.tr.insertText("@").setTime(2300));
  h.choose(2950);
  assert.equal(
    documentToPromptParts(h.state.doc.toJSON()).filter((part) => part.type === "reference").length,
    2,
  );
  h.dispatch(h.state.tr.insertText("tail").setTime(3600));
  h.removeReferences();
  const synchronization = createPromptSyncTransaction(
    h.state,
    promptPartsToDocument("originaltail"),
  );
  assert.ok(synchronization);
  assert.equal(synchronization.getMeta("addToHistory"), false);
  h.dispatch(synchronization.setMeta("preventUpdate", true));
  assert.ok(h.undo());
  assert.equal(h.state.doc.textContent, "original");
  assert.equal(
    documentToPromptParts(h.state.doc.toJSON()).some((part) => part.type === "reference"),
    false,
  );
  for (let count = 0; count < 8 && h.undo(); count++) {
    assert.equal(
      documentToPromptParts(h.state.doc.toJSON()).some((part) => part.type === "reference"),
      false,
    );
  }
});
