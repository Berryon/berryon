import assert from "node:assert/strict";
import test from "node:test";
import {
  buildComposerReferenceContent,
  hasComposerContent,
  serializeComposerDocument,
} from "./chat-composer-document";

test("reference insertion leaves editable space after every capsule", () => {
  const content = buildComposerReferenceContent([
    {
      id: "a",
      url: "https://cdn.example.com/a.png",
      uploadedUrl: "",
      label: "Reference 1",
      pending: true,
      uploadState: "ready",
    },
  ]);

  assert.equal(content.at(-1)?.type, "text");
  assert.equal(content.at(-1)?.text, " ");
});

test("composer serialization preserves text and independent reference order", () => {
  const editorJson = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Use " },
          {
            type: "composerReference",
            attrs: {
              id: "a",
              url: "https://cdn.example.com/a.png",
              label: "Reference 1",
            },
          },
          {
            type: "composerReference",
            attrs: {
              id: "b",
              url: "https://cdn.example.com/b.png",
              label: "Reference 2",
            },
          },
          { type: "text", text: " for the layout" },
        ],
      },
    ],
  };
  const result = serializeComposerDocument(editorJson);

  assert.deepEqual(result.content, [
    { type: "text", content: "Use " },
    {
      type: "references",
      items: [
        { id: "a", url: "https://cdn.example.com/a.png", label: "Reference 1" },
        { id: "b", url: "https://cdn.example.com/b.png", label: "Reference 2" },
      ],
    },
    { type: "text", content: " for the layout" },
  ]);
  assert.deepEqual(
    result.references.map((reference) => reference.id),
    ["a", "b"],
  );
  assert.equal(hasComposerContent(result.content), true);
  assert.deepEqual(result.editorJson, editorJson);
});

test("a reference-only composer document can be sent", () => {
  assert.equal(
    hasComposerContent([
      {
        type: "references",
        items: [{ id: "a", url: "https://cdn.example.com/a.png", label: "Reference 1" }],
      },
    ]),
    true,
  );
});
