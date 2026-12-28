import { mergeAttributes, Node as TiptapNode } from "@tiptap/core";
import { type NodeViewProps, NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import { createContext, type ReactNode, useContext } from "react";
import { type ComposerReferenceAttrs, ComposerReferenceChipView } from "./composer-reference-chip";
import { useSketchReferencePreview } from "./use-sketch-reference-preview";

export type {
  ComposerReferenceAttrs,
  ComposerReferenceUploadState,
} from "./composer-reference-chip";

function referenceText(attrs: ComposerReferenceAttrs) {
  return `@${attrs.label}`;
}

export interface ComposerReferenceDisplay {
  icon?: ReactNode;
  src?: string | null;
  missing?: boolean;
  onRetry?: () => void;
}

export const ComposerReferenceDisplays = createContext<
  ((id: string) => ComposerReferenceDisplay | undefined) | null
>(null);

function ComposerReferenceNodeView({ node, deleteNode }: NodeViewProps) {
  const attrs = node.attrs as ComposerReferenceAttrs;
  const display = useContext(ComposerReferenceDisplays)?.(attrs.id);
  return (
    <NodeViewWrapper as="span" contentEditable={false}>
      <ComposerReferenceChip attrs={attrs} onRemove={deleteNode} display={display} />
    </NodeViewWrapper>
  );
}

export function ComposerReferenceChip({
  attrs,
  onRemove,
  display,
}: {
  attrs: ComposerReferenceAttrs;
  onRemove: () => void;
  display?: ComposerReferenceDisplay;
}) {
  const sketchPreview = useSketchReferencePreview(attrs.id);
  return (
    <ComposerReferenceChipView
      attrs={attrs}
      src={display?.src || sketchPreview || attrs.uploadedUrl || attrs.url}
      fallback={display?.icon}
      missing={display?.missing}
      onRetry={display?.onRetry}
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
