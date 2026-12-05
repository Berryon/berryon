import type { Editor } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion, { findSuggestionMatch } from "@tiptap/suggestion";
import {
  createPromptMentionCancellation,
  type PromptMentionRange,
} from "./node-flow-prompt-document";

export const promptSuggestionKey = new PluginKey("nodeFlowPromptSuggestion");

/** Match source NL: a newly active suggestion requires @ immediately before the caret. */
export function createPromptSuggestionPlugin(
  editor: Editor,
  options: {
    ready: () => boolean;
    onChange: (range: PromptMentionRange | null) => void;
  },
) {
  return Suggestion({
    editor,
    pluginKey: promptSuggestionKey,
    char: "@",
    allowedPrefixes: null,
    allowSpaces: true,
    // The existing picker owns outside dismissal and positioning.
    dismissOnOutsideClick: false,
    findSuggestionMatch(config) {
      if (promptSuggestionKey.getState(editor.state)?.active) {
        const match = findSuggestionMatch(config);
        return match?.query.startsWith(" ") ? null : match;
      }
      const { $position } = config;
      const position = $position.pos;
      if (
        position <= $position.start() ||
        $position.doc.textBetween(position - 1, position, "\0", "\0") !== "@"
      )
        return null;
      return { range: { from: position - 1, to: position }, query: "", text: "@" };
    },
    allow: ({ isActive }) => !!isActive || (options.ready() && editor.isFocused),
    render: () => ({
      onStart: ({ range }) => options.onChange(range),
      onUpdate: ({ range }) => options.onChange(range),
      onExit: () => options.onChange(null),
      onKeyDown: ({ event, range }) => {
        if (event.isComposing || event.keyCode === 229 || event.key !== "Escape") return false;
        const cancellation = createPromptMentionCancellation(editor.state, range);
        if (cancellation) editor.view.dispatch(cancellation);
        return true;
      },
    }),
  });
}
