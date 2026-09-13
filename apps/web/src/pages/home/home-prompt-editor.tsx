import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { serializeComposerDocument } from "@/components/canvas/chat-composer-document";
import { ComposerSkillNode } from "@/components/canvas/chat-composer-skill-node";
import { focusComposerEditor } from "@/lib/composer-focus";
import { getHomePromptText, shouldSubmitHomePrompt } from "./home-prompt-panel-utils";

type Skill = { skillId: string; title: string };
interface Props {
  value: string;
  skill: Skill | null;
  disabled: boolean;
  canSubmit: boolean;
  placeholder: string;
  onChange: (text: string) => void;
  onSkillChange: (skill: Skill | null) => void;
  onSubmit: () => void;
}

export function HomePromptEditor(props: Props) {
  // Inline node views must not suspend while ProseMirror commits a transaction.
  useTranslation("canvas");
  const skillId = props.skill?.skillId;
  const skillTitle = props.skill?.title;
  const callbacks = useRef(props);
  callbacks.current = props;
  const editor = useEditor({
    immediatelyRender: false,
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
    content: { type: "doc", content: [{ type: "paragraph" }] },
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": props.placeholder,
        "data-home-prompt-input": "true",
        class:
          "min-h-[120px] max-h-64 w-full overflow-y-auto bg-transparent text-base leading-8 outline-hidden",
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
        editor.commands.setContent(
          {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [
                  ...(skill ? [{ type: "composerSkill", attrs: skill }] : []),
                  ...(props.value ? [{ type: "text", text: props.value }] : []),
                ],
              },
            ],
          },
          { emitUpdate: false },
        );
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
