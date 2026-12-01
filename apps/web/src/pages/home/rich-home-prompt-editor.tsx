import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { serializeComposerDocument } from "@/components/canvas/chat-composer-document";
import { ComposerSkillNode } from "@/components/canvas/chat-composer-skill-node";
import { focusComposerEditor } from "@/lib/composer-focus";
import type { HomePromptEditorProps } from "./home-prompt-editor";
import { getHomePromptText, shouldSubmitHomePrompt } from "./home-prompt-panel-utils";

function promptDocument(value: string, skill: HomePromptEditorProps["skill"]) {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          ...(skill ? [{ type: "composerSkill", attrs: skill }] : []),
          ...(value ? [{ type: "text", text: value }] : []),
        ],
      },
    ],
  };
}

export function RichHomePromptEditor(
  props: HomePromptEditorProps & { takeSelection: () => [number, number] | null },
) {
  // Inline node views must not suspend while ProseMirror commits a transaction.
  useTranslation("canvas");
  const skillId = props.skill?.skillId;
  const skillTitle = props.skill?.title;
  const callbacks = useRef(props);
  callbacks.current = props;
  const editor = useEditor({
    immediatelyRender: true,
    editable: !props.disabled,
    extensions: [
      StarterKit.configure({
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
      }),
      ComposerSkillNode,
    ],
    content: promptDocument(props.value, props.skill),
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": props.placeholder,
        "data-home-prompt-input": "true",
        class:
          "min-h-[64px] max-h-64 w-full overflow-y-auto bg-transparent text-base leading-8 outline-hidden",
      },
      handleKeyDown: (_view, event) => {
        if (!shouldSubmitHomePrompt(event, callbacks.current.canSubmit)) return false;
        event.preventDefault();
        callbacks.current.onSubmit();
        return true;
      },
    },
    onUpdate: ({ editor: current }) => {
      const document = serializeComposerDocument(current.getJSON());
      const text = getHomePromptText(document.content);
      if (text !== callbacks.current.value) callbacks.current.onChange(text);
      if (
        document.skill?.skillId !== callbacks.current.skill?.skillId ||
        document.skill?.title !== callbacks.current.skill?.title
      )
        callbacks.current.onSkillChange(document.skill ?? null);
    },
  });

  useLayoutEffect(() => {
    // EditorContent moves its DOM during mount (twice in React StrictMode).
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || editor.isDestroyed) return;
      const selection = props.takeSelection();
      if (!selection || !editor.isEditable || document.activeElement !== document.body) return;
      // The first paragraph starts at 1; a leading skill atom occupies one position.
      const offset = editor.state.doc.firstChild?.firstChild?.type.name === "composerSkill" ? 2 : 1;
      editor.commands.setTextSelection({ from: offset + selection[0], to: offset + selection[1] });
      editor.view.focus();
    });
    return () => {
      cancelled = true;
    };
  }, [editor, props.takeSelection]);

  const isEmpty = useEditorState({
    editor,
    selector: ({ editor: current }) => current?.isEmpty ?? true,
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!props.disabled, false);
  }, [editor, props.disabled]);

  useEffect(() => {
    if (!editor) return;
    const skill = skillId ? { skillId, title: skillTitle ?? skillId } : null;
    let cancelled = false;
    // React node views flush synchronously; update them outside React's effect commit.
    queueMicrotask(() => {
      if (cancelled || editor.isDestroyed) return;
      const document = serializeComposerDocument(editor.getJSON());
      const text = getHomePromptText(document.content);
      if (text !== props.value) {
        editor.commands.setContent(promptDocument(props.value, skill), { emitUpdate: false });
        return;
      }
      if (document.skill?.skillId === skillId && document.skill?.title === skillTitle) return;
      const transaction = editor.state.tr;
      const ranges: Array<{ from: number; to: number }> = [];
      transaction.doc.descendants((node, position) => {
        if (node.type.name === "composerSkill")
          ranges.push({ from: position, to: position + node.nodeSize });
      });
      for (const range of ranges.reverse()) transaction.delete(range.from, range.to);
      if (skill)
        transaction.insert(
          transaction.selection.from,
          editor.schema.nodes.composerSkill.create(skill),
        );
      // External selection sync must not be read as the user deleting a capsule.
      transaction.setMeta("preventUpdate", true);
      editor.view.dispatch(transaction);
      if (skill) focusComposerEditor(editor);
    });
    return () => {
      cancelled = true;
    };
  }, [editor, props.value, skillId, skillTitle]);

  return (
    <div className="relative min-w-0 flex-1">
      <EditorContent editor={editor} />
      {isEmpty && (
        <span className="pointer-events-none absolute inset-x-0 top-0 text-base leading-8 text-muted-foreground/70">
          {props.placeholder}
        </span>
      )}
    </div>
  );
}
