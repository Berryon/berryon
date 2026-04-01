import type { MentionItem } from "@/hooks/use-mention-items";
import { EditorContent, useEditor as useTiptapEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef } from "react";
import { type SuggestionState, createMentionExtension } from "./mention-extension";

interface PromptEditorProps {
  value: string;
  onChange: (text: string) => void;
  onSubmit: () => void;
  placeholder: string;
  mentionItems: MentionItem[];
  onMentionSelect?: (item: MentionItem) => void;
}

/**
 * A Tiptap-based prompt editor that replaces the plain textarea.
 * Supports @ mentions for characters and named images.
 *
 * - Enter submits, Shift+Enter inserts a new line
 * - When the mention suggestion popup is open, Enter selects the item instead
 * - Extracts plain text (mention nodes output their label)
 * - Auto-grows between minHeight and maxHeight
 */
export function PromptEditor({
  value,
  onChange,
  onSubmit,
  placeholder,
  mentionItems,
  onMentionSelect,
}: PromptEditorProps) {
  const isInternalUpdate = useRef(false);
  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Keep a stable ref to mentionItems so the extension's getItems reads fresh data
  const mentionItemsRef = useRef(mentionItems);
  mentionItemsRef.current = mentionItems;

  const onMentionSelectRef = useRef(onMentionSelect);
  onMentionSelectRef.current = onMentionSelect;

  // Shared mutable state to track whether the suggestion popup is open.
  // When open, Enter should select a suggestion rather than submit the prompt.
  const suggestionStateRef = useRef<SuggestionState>({ isOpen: false });

  const mentionExtension = useRef(
    createMentionExtension({
      getItems: () => mentionItemsRef.current,
      onSelect: (item) => onMentionSelectRef.current?.(item),
      suggestionState: suggestionStateRef.current,
    }),
  ).current;

  const editor = useTiptapEditor({
    extensions: [
      StarterKit.configure({
        // Only keep the bare essentials: Document, Paragraph, Text, HardBreak
        heading: false,
        bold: false,
        italic: false,
        strike: false,
        code: false,
        codeBlock: false,
        blockquote: false,
        bulletList: false,
        orderedList: false,
        listItem: false,
        listKeymap: false,
        link: false,
        horizontalRule: false,
        dropcursor: false,
        gapcursor: false,
        underline: false,
        trailingNode: false,
        undoRedo: false,
      }),
      mentionExtension,
    ],
    content: value || "",
    editorProps: {
      attributes: {
        class:
          "w-full resize-none border-none bg-transparent text-sm leading-[1.5] text-foreground outline-none",
        style: "min-height: 40px; max-height: 100px; overflow-y: auto;",
      },
      handleKeyDown: (_view, event) => {
        // When the mention suggestion popup is open, let the suggestion plugin handle Enter
        if (suggestionStateRef.current.isOpen) {
          return false;
        }
        // Enter without Shift submits; Shift+Enter inserts hard break
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          onSubmitRef.current();
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      isInternalUpdate.current = true;
      // getText() outputs mention nodes via renderText (label only)
      onChangeRef.current(ed.getText());
    },
  });

  // Sync external value changes into the editor (e.g., after generation clears prompt)
  useEffect(() => {
    if (!editor) return;
    if (isInternalUpdate.current) {
      isInternalUpdate.current = false;
      return;
    }
    const currentText = editor.getText();
    if (currentText !== value) {
      editor.commands.setContent(value || "");
    }
  }, [editor, value]);

  return (
    <div className="prompt-editor-wrapper relative">
      <EditorContent editor={editor} />
      {/* Placeholder overlay — shown when editor is empty */}
      {editor?.isEmpty && (
        <div className="pointer-events-none absolute inset-0 flex items-start text-sm leading-[1.5] text-muted-foreground">
          {placeholder}
        </div>
      )}
    </div>
  );
}
