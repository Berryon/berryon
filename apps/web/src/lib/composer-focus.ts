import type { Editor } from "@tiptap/core";

/** An explicit composer action must not steal focus back after the user moves away. */
export function focusComposerEditor(editor: Editor, position?: "start" | "end") {
  const document = editor.view.dom.ownerDocument;
  const activeElement = document.activeElement;
  requestAnimationFrame(() => {
    if (editor.isDestroyed || document.activeElement !== activeElement) return;
    if (position) {
      editor.commands.setTextSelection(position === "start" ? 0 : editor.state.doc.content.size);
    }
    // Focus directly here; TipTap's focus command schedules another unguarded frame.
    editor.view.focus();
  });
}
