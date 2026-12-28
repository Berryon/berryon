import { mergeAttributes, Node as TiptapNode } from "@tiptap/core";
import { type NodeViewProps, NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import { type ComposerReferenceAttrs, ComposerReferenceChipView } from "./composer-reference-chip";
import { useSketchReferencePreview } from "./use-sketch-reference-preview";

export type {
  ComposerReferenceAttrs,
  ComposerReferenceUploadState,
} from "./composer-reference-chip";

function referenceText(attrs: ComposerReferenceAttrs) {
  return `@${attrs.label}`;
}

function ComposerReferenceNodeView({ node, deleteNode }: NodeViewProps) {
  return (
    <NodeViewWrapper as="span" contentEditable={false}>
      <ComposerReferenceChip attrs={node.attrs as ComposerReferenceAttrs} onRemove={deleteNode} />
    </NodeViewWrapper>
  );
}

export function ComposerReferenceChip({
  attrs,
  onRemove,
}: {
  attrs: ComposerReferenceAttrs;
  onRemove: () => void;
}) {
  const sketchPreview = useSketchReferencePreview(attrs.id);
  return (
    <ComposerReferenceChipView
      attrs={attrs}
      src={sketchPreview || attrs.uploadedUrl || attrs.url}
      onRemove={onRemove}
    />
  );
}

export const ComposerReferenceNode = TiptapNode.create({
  name: "composerReference",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      id: { default: "" },
      url: { default: "" },
      uploadedUrl: { default: "" },
      label: { default: "" },
      pending: { default: false },
      uploadState: { default: "ready" },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-composer-reference]" }];
  },

  renderHTML({ HTMLAttributes }) {
    const attrs = HTMLAttributes as ComposerReferenceAttrs;
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-composer-reference": attrs.id,
        "data-pending": attrs.pending ? "true" : "false",
      }),
      referenceText(attrs),
    ];
  },

  renderText({ node }) {
    return referenceText(node.attrs as ComposerReferenceAttrs);
  },

  addNodeView() {
    return ReactNodeViewRenderer(ComposerReferenceNodeView, {
      className: "inline-block pr-1 pl-0.5 align-middle",
    });
  },
});
