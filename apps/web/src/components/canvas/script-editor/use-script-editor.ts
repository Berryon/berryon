import { useEditor as useTiptapEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef } from "react";
import { Markdown } from "tiptap-markdown";

interface UseScriptEditorOptions {
  content: string;
  editable: boolean;
  onUpdate: (markdown: string) => void;
}

function getMarkdown(editor: { storage: Record<string, any> }): string {
  return editor.storage.markdown.getMarkdown();
}

export function useScriptEditor({ content, editable, onUpdate }: UseScriptEditorOptions) {
  const isInternalUpdate = useRef(false);

  const editor = useTiptapEditor({
    extensions: [StarterKit, Markdown],
    content,
    editable,
    onUpdate({ editor }) {
      isInternalUpdate.current = true;
      onUpdate(getMarkdown(editor));
    },
  });

  // Sync editable state
  useEffect(() => {
    if (editor && editor.isEditable !== editable) {
      editor.setEditable(editable);
    }
  }, [editor, editable]);

  // Sync external content changes (e.g. from AI agent)
  useEffect(() => {
    if (!editor) return;
    if (isInternalUpdate.current) {
      isInternalUpdate.current = false;
      return;
    }
    const currentMarkdown = getMarkdown(editor);
    if (currentMarkdown !== content) {
      editor.commands.setContent(content, { emitUpdate: false });
    }
  }, [editor, content]);

  return editor;
}
