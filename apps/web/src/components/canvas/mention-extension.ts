import { type MentionItem, filterMentionItems } from "@/hooks/use-mention-items";
import { Mention } from "@tiptap/extension-mention";
import { ReactRenderer } from "@tiptap/react";
import type { SuggestionOptions } from "@tiptap/suggestion";
import { MentionList, type MentionListRef } from "./mention-list";

/** Shared mutable flag that tracks whether the suggestion popup is open. */
export interface SuggestionState {
  isOpen: boolean;
}

/**
 * Create the Mention extension configured with suggestion rendering.
 *
 * `getItems` is called by the suggestion plugin to fetch filtered items.
 * `onSelect` is called when a mention is selected (for injecting character refs).
 * `suggestionState` is a shared mutable object used by the prompt editor to
 * decide whether Enter should submit or be handled by the suggestion list.
 *
 * The popup is rendered as a plain DOM element positioned below the cursor.
 */
export function createMentionExtension({
  getItems,
  onSelect,
  suggestionState,
}: {
  getItems: () => MentionItem[];
  onSelect?: (item: MentionItem) => void;
  suggestionState: SuggestionState;
}) {
  const suggestion: Partial<SuggestionOptions<MentionItem>> = {
    char: "@",
    allowSpaces: true,

    items: ({ query }) => {
      return filterMentionItems(getItems(), query);
    },

    render: () => {
      let component: ReactRenderer<MentionListRef> | null = null;
      let popup: HTMLDivElement | null = null;

      function positionPopup(clientRect: (() => DOMRect | null) | null | undefined) {
        if (!popup || !clientRect) return;
        const rect = clientRect();
        if (!rect) return;
        popup.style.position = "fixed";
        popup.style.left = `${rect.left}px`;
        popup.style.top = `${rect.bottom + 4}px`;
        popup.style.zIndex = "300";
      }

      return {
        onStart: (props) => {
          suggestionState.isOpen = true;

          component = new ReactRenderer(MentionList, {
            props: {
              ...props,
              command: (item: MentionItem) => {
                props.command({ id: item.id, label: item.name });
                onSelect?.(item);
              },
            },
            editor: props.editor,
          });

          popup = document.createElement("div");
          popup.style.position = "fixed";
          popup.style.zIndex = "300";
          popup.appendChild(component.element);
          document.body.appendChild(popup);

          positionPopup(props.clientRect);
        },

        onUpdate: (props) => {
          if (!component) return;

          component.updateProps({
            ...props,
            command: (item: MentionItem) => {
              props.command({ id: item.id, label: item.name });
              onSelect?.(item);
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
