import assert from "node:assert/strict";
import test from "node:test";
import { splitBlock } from "@tiptap/pm/commands";
import { history, redo, undo } from "@tiptap/pm/history";
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import {
  createNodeFlowTextPaste,
  nodeFlowDocumentToText,
  nodeFlowTextToDocument,
  readNodeFlowTextClipboard,
} from "./text-document";

const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "inline*", group: "block" },
    text: { group: "inline" },
    hardBreak: { inline: true, group: "inline", selectable: false },
  },
});

test("non-text clipboard is ignored while an explicit empty plain-text payload remains valid", () => {
  assert.equal(readNodeFlowTextClipboard(null), null);
  assert.equal(
    readNodeFlowTextClipboard({
      types: ["image/png"],
      getData: () => {
        throw new Error("non-text clipboard must not be read as empty text");
      },
    }),
    null,
  );
  assert.equal(readNodeFlowTextClipboard({ types: ["text/plain"], getData: () => "" }), "");
});

test("legacy text round trips literally, including empty paragraphs and hard breaks", () => {
  const texts = [
    "",
    "# heading\n**bold** <script>alert(1)</script>",
    "  leading and trailing  ",
    "😀中文",
  ];
  for (let count = 1; count <= 8; count++) {
    texts.push(`a${"\n".repeat(count)}b`, `${"\n".repeat(count)}a${"\n".repeat(count)}`);
  }
  for (const text of texts) {
    const document = schema.nodeFromJSON(nodeFlowTextToDocument(text));
    assert.equal(nodeFlowDocumentToText(document), text);
    assert.equal(document.firstChild?.type.name, "paragraph");
  }
});

test("new clipboard single line feeds fold to spaces while blank lines retain paragraphs", () => {
  let state = EditorState.create({ schema });
  state = state.apply(
    state.tr.replaceSelection(
      createNodeFlowTextPaste(schema, "# title\n**literal**\r\n\r\n<em>text</em>"),
    ),
  );
  assert.equal(nodeFlowDocumentToText(state.doc), "# title **literal**\n\n<em>text</em>");
  assert.equal(state.doc.childCount, 2);
  assert.equal(state.doc.firstChild?.childCount, 1);
});

test("native paragraph split serializes two LFs and remains undoable without reparsing", () => {
  let state = EditorState.create({ schema, plugins: [history()] });
  state = state.apply(state.tr.insertText("first"));
  assert.ok(
    splitBlock(state, (transaction) => {
      state = state.apply(transaction);
    }),
  );
  state = state.apply(state.tr.insertText("second"));
  assert.equal(nodeFlowDocumentToText(state.doc), "first\n\nsecond");
  assert.ok(
    undo(state, (transaction) => {
      state = state.apply(transaction);
    }),
  );
  assert.equal(nodeFlowDocumentToText(state.doc), "");
  assert.ok(
    redo(state, (transaction) => {
      state = state.apply(transaction);
    }),
  );
  assert.equal(nodeFlowDocumentToText(state.doc), "first\n\nsecond");
});

test("pasting replaces only the active selection, keeping surrounding legacy hard breaks", () => {
  let state = EditorState.create({
    schema,
    doc: schema.nodeFromJSON(nodeFlowTextToDocument("a\nb")),
  });
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 2)));
  state = state.apply(state.tr.replaceSelection(createNodeFlowTextPaste(schema, "x\ny")));
  assert.equal(nodeFlowDocumentToText(state.doc), "ax y\nb");
});
