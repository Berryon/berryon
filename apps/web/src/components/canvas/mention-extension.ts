import { computePosition, flip, offset, shift } from "@floating-ui/dom";
import type { Editor, Range } from "@tiptap/core";
import { Mention } from "@tiptap/extension-mention";
import { ReactRenderer } from "@tiptap/react";
import type { SuggestionOptions } from "@tiptap/suggestion";
import { filterMentionItems, type MentionItem } from "@/hooks/use-mention-items";
import { MentionList, type MentionListRef } from "./mention-list";

/** Shared mutable flag that tracks whether the suggestion popup is open. */
export interface SuggestionState {
  isOpen: boolean;
}

/**
 * Create the Mention extension configured with suggestion rendering.
 *
 * `getItems` is called by the suggestion plugin to fetch filtered items.
 * `suggestionState` is a shared mutable object used by the prompt editor to
 * decide whether Enter should submit or be handled by the suggestion list.
 *
 * The popup is rendered as a plain DOM element positioned below the cursor.
 */
export function createMentionExtension({
  getItems,
  suggestionState,
  onSelect,
}: {
  getItems: () => MentionItem[];
  suggestionState: SuggestionState;
  onSelect?: (input: { editor: Editor; item: MentionItem; range: Range }) => boolean;
}) {
  const suggestion: Partial<SuggestionOptions<MentionItem>> = {
    char: "@",
    allowSpaces: true,
    allowedPrefixes: null,

    items: ({ query }) => {
      return filterMentionItems(getItems(), query);
    },

    render: () => {
      let component: ReactRenderer<MentionListRef> | null = null;
      let popup: HTMLDivElement | null = null;
      let latestClientRect: (() => DOMRect | null) | null | undefined = null;
      // The list renders (and loads assets) after the first measure; re-place it whenever its
      // size changes so `flip` can open it upward instead of running past the viewport bottom.
      let resizeObserver: ResizeObserver | null = null;

      function positionPopup(clientRect: (() => DOMRect | null) | null | undefined) {
        latestClientRect = clientRect;
        if (!popup || !clientRect) return;
        const rect = clientRect();
        if (!rect) return;
        const currentPopup = popup;
        void computePosition({ getBoundingClientRect: () => rect }, currentPopup, {
          placement: "bottom-start",
          strategy: "fixed",
          middleware: [offset(4), flip({ padding: 8 }), shift({ padding: 8 })],
        }).then(({ x, y }) => {
          if (popup !== currentPopup) return;
          currentPopup.style.left = `${x}px`;
          currentPopup.style.top = `${y}px`;
          currentPopup.style.visibility = "visible";
        });
      }

      return {
        onStart: (props) => {
          suggestionState.isOpen = true;

          component = new ReactRenderer(MentionList, {
            props: {
              ...props,
              command: (item: MentionItem) => {
                if (onSelect?.({ editor: props.editor, item, range: props.range })) return;
                props.command({ id: item.id, label: item.name });
              },
            },
            editor: props.editor,
          });

          popup = document.createElement("div");
          popup.style.position = "fixed";
          popup.style.zIndex = "300";
          popup.style.visibility = "hidden";
          popup.appendChild(component.element);
          document.body.appendChild(popup);
          if (typeof ResizeObserver !== "undefined") {
            resizeObserver = new ResizeObserver(() => positionPopup(latestClientRect));
            resizeObserver.observe(popup);
          }

          positionPopup(props.clientRect);
        },

        onUpdate: (props) => {
          if (!component) return;

          component.updateProps({
            ...props,
            command: (item: MentionItem) => {
              if (onSelect?.({ editor: props.editor, item, range: props.range })) return;
              props.command({ id: item.id, label: item.name });
            },
          });

          positionPopup(props.clientRect);
        },

        onKeyDown: (props) => {
          if (props.event.key === "Escape") {
            cleanup();
            return true;
          }
          return component?.ref?.onKeyDown(props) ?? false;
        },

        onExit: () => {
          cleanup();
        },
      };

      function cleanup() {
        suggestionState.isOpen = false;
        resizeObserver?.disconnect();
        resizeObserver = null;
        if (popup) {
          popup.remove();
          popup = null;
        }
        component?.destroy();
        component = null;
      }
    },
  };

  return Mention.configure({
    HTMLAttributes: {
      class: "mention-tag",
    },
    renderText: ({ node }) => {
      // Plain text output: just the label (no @ prefix)
      return node.attrs.label ?? node.attrs.id ?? "";
    },
    suggestion,
  });
}
