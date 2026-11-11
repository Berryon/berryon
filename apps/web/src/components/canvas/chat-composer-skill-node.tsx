import { PuzzlePieceIcon, XIcon } from "@phosphor-icons/react";
import { mergeAttributes, Node as TiptapNode } from "@tiptap/core";
import { type NodeViewProps, NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import { useTranslation } from "react-i18next";

export interface ComposerSkillAttrs {
  skillId: string;
  title: string;
  version?: string;
}

function ComposerSkillNodeView({ node, deleteNode }: NodeViewProps) {
  const attrs = node.attrs as ComposerSkillAttrs;
  const { t } = useTranslation("canvas");
  return (
    <NodeViewWrapper
      as="span"
      contentEditable={false}
      data-composer-skill={attrs.skillId}
      className="group relative inline-flex h-7 max-w-[190px] select-none items-center gap-1 rounded-[9px] border border-border/80 bg-background/90 px-2 align-middle text-sm text-foreground"
    >
      <PuzzlePieceIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate font-medium">@{attrs.title}</span>
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          deleteNode();
        }}
        className="-right-1 -top-1 absolute grid h-[17px] w-[17px] place-items-center rounded-full border border-border/80 bg-popover text-muted-foreground shadow-xs transition-opacity hover:bg-accent hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
        aria-label={t("chat.removeSkill")}
      >
        <XIcon className="h-2.5 w-2.5" weight="bold" />
      </button>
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
