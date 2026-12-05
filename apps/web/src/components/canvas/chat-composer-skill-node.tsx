import { mergeAttributes, Node as TiptapNode } from "@tiptap/core";
import { type NodeViewProps, NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import { ComposerSkillChip } from "./composer-skill-chip";

export interface ComposerSkillAttrs {
  skillId: string;
  title: string;
  version?: string;
}

function ComposerSkillNodeView({ node, deleteNode }: NodeViewProps) {
  const attrs = node.attrs as ComposerSkillAttrs;
  return (
    <NodeViewWrapper as="span" contentEditable={false}>
      <ComposerSkillChip skill={attrs} onRemove={deleteNode} />
    </NodeViewWrapper>
  );
}

export const ComposerSkillNode = TiptapNode.create({
  name: "composerSkill",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      skillId: { default: "" },
      title: { default: "" },
      version: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-composer-skill]" }];
  },

  renderHTML({ HTMLAttributes }) {
    const attrs = HTMLAttributes as ComposerSkillAttrs;
    return [
      "span",
      mergeAttributes(HTMLAttributes, { "data-composer-skill": attrs.skillId }),
      `@${attrs.title}`,
    ];
  },

  renderText({ node }) {
    return `@${(node.attrs as ComposerSkillAttrs).title}`;
  },

  addNodeView() {
    return ReactNodeViewRenderer(ComposerSkillNodeView, {
      className: "inline-block pr-1 pl-0.5 align-middle",
    });
  },
});
