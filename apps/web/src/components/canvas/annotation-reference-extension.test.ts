import assert from "node:assert/strict";
import test from "node:test";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import {
  AnnotationReference,
  annotationReferenceToText,
  insertAnnotationReferenceAtEnd,
} from "./annotation-reference-extension";

test("serializes an annotation reference as a readable stable label", () => {
  assert.equal(
    annotationReferenceToText({
      annotationId: "area-1",
      label: "Area 1",
      kind: "area",
      color: "#8b5cf6",
    }),
    "Area 1",
  );
  assert.equal(
    annotationReferenceToText({
      annotationId: "point-1",
      label: "",
      kind: "point",
      color: "#06b6d4",
    }),
    "point-1",
  );
});

test("appends a reference without replacing the currently selected reference", () => {
  const editor = new Editor({
    extensions: [StarterKit, AnnotationReference],
    content: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "annotationReference",
              attrs: {
                annotationId: "area-1",
                label: "Area 1",
                kind: "area",
                color: "#8b5cf6",
              },
            },
            { type: "text", text: " Change the chair." },
          ],
        },
      ],
    },
  });

  editor.commands.setNodeSelection(1);
  insertAnnotationReferenceAtEnd(editor, {
    annotationId: "point-1",
    label: "Point 1",
    kind: "point",
    color: "#06b6d4",
  });

  const labels: string[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === "annotationReference") labels.push(node.attrs.label);
  });
  assert.deepEqual(labels, ["Area 1", "Point 1"]);
  editor.destroy();
});
