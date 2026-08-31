import assert from "node:assert/strict";
import test from "node:test";
import { Fragment, Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { buildComposerReferenceContent } from "./chat-composer-document";
import { removePendingReferenceNodes } from "./chat-composer-editor";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { content: "inline*", group: "block" },
    text: { group: "inline" },
    composerReference: {
      inline: true,
      group: "inline",
      atom: true,
      attrs: {
        id: { default: "" },
        url: { default: "" },
        uploadedUrl: { default: "" },
        label: { default: "" },
        pending: { default: false },
        uploadState: { default: "ready" },
      },
    },
  },
});

test("repeated pending reference selection leaves no spacer behind", () => {
  let state = EditorState.create({
    schema,
    doc: schema.node("doc", undefined, [
      schema.node("paragraph", undefined, [schema.text("Draft")]),
    ]),
  });
  const reference = {
    id: "canvas-image",
    url: "https://cdn.example.com/reference.png",
    uploadedUrl: "https://cdn.example.com/reference.png",
    label: "Reference 1",
    pending: true,
    uploadState: "ready" as const,
  };

  for (let cycle = 0; cycle < 3; cycle += 1) {
    const content = Fragment.fromJSON(schema, buildComposerReferenceContent([reference]));
    state = state.apply(state.tr.insert(6, content));
    const remove = state.tr;
    removePendingReferenceNodes(remove);
    state = state.apply(remove);
  }

  assert.equal(state.doc.textContent, "Draft");
  assert.equal(state.doc.child(0).content.size, 5);
});
