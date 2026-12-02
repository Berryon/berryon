import { XIcon } from "@phosphor-icons/react";
import { mergeAttributes, Node as TiptapNode } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { type NodeViewProps, NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { type ComposerPinAttrs, useComposerPins } from "@/stores/use-composer-pins";

export const COMPOSER_PIN_NODE = "composerPin";

function ComposerPinNodeView({ node, deleteNode }: NodeViewProps) {
  return (
    <NodeViewWrapper as="span" contentEditable={false}>
      <ComposerPinChip attrs={node.attrs as ComposerPinAttrs} onRemove={deleteNode} />
    </NodeViewWrapper>
  );
}

export function ComposerPinBadge({ number, className }: { number: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1 font-semibold text-[11px] text-primary-foreground tabular-nums leading-none",
        className,
      )}
    >
      {number}
    </span>
  );
}

function ComposerPinChip({ attrs, onRemove }: { attrs: ComposerPinAttrs; onRemove: () => void }) {
  const { t } = useTranslation("canvas");
  const editing = useComposerPins((state) => state.editingPinId === attrs.pinId);
  const note = attrs.note.trim();
  return (
    <span
      contentEditable={false}
      data-composer-pin={attrs.pinId}
      className={cn(
        "group relative inline-flex h-7 max-w-[200px] select-none items-center rounded-full border align-middle text-sm transition-colors hover:border-border hover:bg-accent/60",
        editing ? "border-primary/70 bg-primary/10" : "border-border/80 bg-background/90",
      )}
    >
      <button
        type="button"
        className="inline-flex h-full min-w-0 cursor-pointer items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-1"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => useComposerPins.getState().setEditingPin(attrs.pinId)}
        title={note || t("chat.pins.noNote")}
        aria-label={t("chat.pins.edit", { number: attrs.number })}
      >
        <ComposerPinBadge number={attrs.number} />
        <span className={cn("truncate", note ? "text-foreground" : "text-muted-foreground")}>
          {note || t("chat.pins.noNote")}
        </span>
      </button>
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onRemove();
        }}
        className="-right-1 -top-1 absolute grid h-[17px] w-[17px] place-items-center rounded-full border border-border/80 bg-popover text-muted-foreground opacity-0 shadow-xs transition-opacity hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
        aria-label={t("chat.pins.remove", { number: attrs.number })}
      >
        <XIcon className="h-2.5 w-2.5" weight="bold" />
      </button>
    </span>
  );
}

export const ComposerPinNode = TiptapNode.create({
  name: COMPOSER_PIN_NODE,
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      pinId: { default: "" },
      number: { default: 1 },
      imageUrl: { default: "" },
      shapeId: { default: "" },
      imageLabel: { default: "" },
      x: { default: 0 },
      y: { default: 0 },
      note: { default: "" },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-composer-pin]" }];
  },

  renderHTML({ HTMLAttributes }) {
    const attrs = HTMLAttributes as ComposerPinAttrs;
    return [
      "span",
      mergeAttributes(HTMLAttributes, { "data-composer-pin": attrs.pinId }),
      `#${attrs.number}`,
    ];
  },

  renderText({ node }) {
    return `#${(node.attrs as ComposerPinAttrs).number}`;
  },

  addNodeView() {
    return ReactNodeViewRenderer(ComposerPinNodeView, {
      className: "inline-block pr-1 pl-0.5 align-middle",
    });
  },

  addProseMirrorPlugins() {
    return [
      // Pins are numbered by their order in the message; removing one renumbers the rest.
      new Plugin({
        appendTransaction(transactions, _oldState, state) {
          if (!transactions.some((transaction) => transaction.docChanged)) return null;
          const transaction = state.tr;
          let index = 0;
          state.doc.descendants((node, position) => {
            if (node.type.name !== COMPOSER_PIN_NODE) return;
            index += 1;
            if (node.attrs.number !== index)
              transaction.setNodeMarkup(position, undefined, { ...node.attrs, number: index });
          });
          return transaction.docChanged ? transaction : null;
        },
      }),
    ];
  },
});
