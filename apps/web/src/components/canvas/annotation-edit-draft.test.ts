import assert from "node:assert/strict";
import test from "node:test";
import { readAnnotationDraft } from "./annotation-edit-draft";

test("round-trips freehand marks and instructions while rejecting invalid canvas drafts", () => {
  const draft = {
    annotations: [
      {
        id: "stroke-1",
        kind: "stroke",
        label: "Sketch 1",
        color: "#8b5cf6",
        colorName: "violet",
        paths: [
          [
            { x: 0.1, y: 0.2 },
            { x: 0.3, y: 0.4 },
          ],
        ],
      },
    ],
    promptDoc: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "annotationReference", attrs: { annotationId: "stroke-1" } },
            { type: "text", text: "Add an apple" },
          ],
        },
      ],
    },
    modelId: "gpt-image-2.5-flare",
  };
  assert.deepEqual(readAnnotationDraft(JSON.parse(JSON.stringify(draft))), draft);
  assert.equal(
    readAnnotationDraft({
      ...draft,
      annotations: [{ ...draft.annotations[0], paths: [[{ x: -1, y: 0 }]] }],
    }),
    null,
  );
  assert.equal(readAnnotationDraft({ ...draft, modelId: "unsupported" }), null);
});
