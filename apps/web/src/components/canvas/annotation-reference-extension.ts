import { type Editor, Node as TiptapNode, mergeAttributes } from "@tiptap/core";
import type { AnnotationKind } from "./annotation-edit-types";

export interface AnnotationReferenceAttrs {
  annotationId: string;
  label: string;
  kind: AnnotationKind;
  color: string;
}

export function annotationReferenceToText(attrs: AnnotationReferenceAttrs) {
  return attrs.label || attrs.annotationId;
}

export function insertAnnotationReferenceAtEnd(editor: Editor, attrs: AnnotationReferenceAttrs) {
  const paragraphEnd = Math.max(1, editor.state.doc.content.size - 1);
  editor
    .chain()
    .setTextSelection(paragraphEnd)
    .insertContent([
      { type: "annotationReference", attrs },
      { type: "text", text: " " },
    ])
    .run();
}

export const AnnotationReference = TiptapNode.create({
  name: "annotationReference",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      annotationId: { default: "" },
      label: { default: "" },
      kind: { default: "area" },
      color: { default: "#8b5cf6" },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-annotation-reference]" }];
  },

  renderHTML({ HTMLAttributes }) {
    const attrs = HTMLAttributes as AnnotationReferenceAttrs;
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-annotation-reference": "true",
        "data-annotation-id": attrs.annotationId,
        class: "annotation-reference",
        style: `--annotation-color: ${attrs.color}`,
      }),
      annotationReferenceToText(attrs),
    ];
  },

  renderText({ node }) {
    return annotationReferenceToText(node.attrs as AnnotationReferenceAttrs);
  },
});
