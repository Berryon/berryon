import assert from "node:assert/strict";
import test from "node:test";
import { serializeComposerDocument } from "./chat-composer-document";
import { getPendingCanvasReferences } from "./chat-composer-references";

test("canvas selection previews never edit draft paragraphs or confirmed references", () => {
  const draft = serializeComposerDocument({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Keep this" }] },
      { type: "paragraph" },
      { type: "paragraph", content: [{ type: "text", text: "and this" }] },
    ],
  });
  const before = structuredClone(draft);
  const ref = { id: "canvas-image", src: "https://cdn.example.com/crop.png", locked: false };
  for (let cycle = 0; cycle < 20; cycle++) {
    assert.deepEqual(getPendingCanvasReferences([ref], draft.references), [ref]);
    assert.deepEqual(getPendingCanvasReferences([], draft.references), []);
  }
  assert.deepEqual(draft, before);
  assert.equal(draft.text, "Keep this\n\nand this");
});

test("preview excludes confirmed IDs and URLs and respects the combined reference limit", () => {
  const attached = Array.from({ length: 7 }, (_, index) => ({
    id: String(index),
    url: `https://cdn.example.com/${index}.png`,
    uploadedUrl: "",
    label: "Image",
    pending: false,
    uploadState: "ready" as const,
  }));
  const selected = [
    { id: "0", src: "different.png", locked: false },
    { id: "duplicate-url", src: attached[1].url, locked: false },
    { id: "new-crop", src: "crop.png", locked: false },
    { id: "extra", src: "extra.png", locked: false },
  ];
  assert.deepEqual(
    getPendingCanvasReferences(selected, attached).map((ref) => ref.id),
    ["new-crop"],
  );
});
