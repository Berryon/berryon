import { NodeSelection } from "@tiptap/pm/state";
import { EditorContent, useEditor as useTiptapEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { forwardRef, useCallback, useImperativeHandle, useRef } from "react";
import type { AnnotationPromptNode, ImageAnnotation } from "./annotation-edit-types";
import {
  AnnotationReference,
  insertAnnotationReferenceAtEnd,
} from "./annotation-reference-extension";

export interface AnnotationPromptEditorHandle {
  insertAnnotation: (annotation: ImageAnnotation, focus?: boolean) => void;
  removeAnnotation: (annotationId: string) => void;
  focusAnnotation: (annotationId: string) => boolean;
  hasAnnotation: (annotationId: string) => boolean;
}

interface AnnotationPromptEditorProps {
  onChange: (doc: AnnotationPromptNode, text: string) => void;
  onSubmit: () => void;
  onSelectAnnotation: (annotationId: string) => void;
  placeholder: string;
  initialContent?: AnnotationPromptNode;
}

function findAnnotationPosition(
  editor: NonNullable<ReturnType<typeof useTiptapEditor>>,
  annotationId: string,
) {
  let found: number | null = null;
  editor.state.doc.descendants((node, position) => {
    if (node.type.name === "annotationReference" && node.attrs.annotationId === annotationId) {
      found = position;
      return false;
    }
    return found === null;
  });
  return found;
}

export const AnnotationPromptEditor = forwardRef<
  AnnotationPromptEditorHandle,
  AnnotationPromptEditorProps
>(function AnnotationPromptEditor(
  { onChange, onSubmit, onSelectAnnotation, placeholder, initialContent },
  ref,
) {
  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onSelectRef = useRef(onSelectAnnotation);
  onSelectRef.current = onSelectAnnotation;

  const editor = useTiptapEditor({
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
      AnnotationReference,
    ],
    content: initialContent ?? "",
    onCreate: ({ editor: currentEditor }) =>
      onChangeRef.current(currentEditor.getJSON() as AnnotationPromptNode, currentEditor.getText()),
    editorProps: {
      attributes: {
        class:
          "w-full border-none bg-transparent text-sm leading-[1.55] text-foreground outline-hidden",
        style: "min-height: 72px; max-height: 150px; overflow-y: auto;",
      },
      handleKeyDown: (_view, event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          onSubmitRef.current();
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      onChangeRef.current(currentEditor.getJSON() as AnnotationPromptNode, currentEditor.getText());
    },
    onSelectionUpdate: ({ editor: currentEditor }) => {
      const { selection } = currentEditor.state;
      if (!(selection instanceof NodeSelection)) return;
      const node = selection.node;
      if (node.type.name !== "annotationReference") return;
      const annotationId = node.attrs.annotationId;
      if (typeof annotationId === "string") onSelectRef.current(annotationId);
    },
  });

  const focusAnnotation = useCallback(
    (annotationId: string) => {
      if (!editor) return false;
      const position = findAnnotationPosition(editor, annotationId);
      if (position === null) return false;
      editor.chain().focus().setNodeSelection(position).run();
      return true;
    },
    [editor],
  );

  useImperativeHandle(
    ref,
    () => ({
      insertAnnotation(annotation, focus = true) {
        if (!editor) return;
        if (focusAnnotation(annotation.id)) return;
        insertAnnotationReferenceAtEnd(editor, {
          annotationId: annotation.id,
          label: annotation.label,
          kind: annotation.kind,
          color: annotation.color,
        });
        if (focus) editor.commands.focus("end");
      },
      removeAnnotation(annotationId) {
        if (!editor) return;
        const ranges: Array<{ from: number; to: number }> = [];
        editor.state.doc.descendants((node, position) => {
          if (
            node.type.name === "annotationReference" &&
            node.attrs.annotationId === annotationId
          ) {
            ranges.push({ from: position, to: position + node.nodeSize });
          }
        });
        if (ranges.length === 0) return;
        const transaction = editor.state.tr;
        for (const range of ranges.reverse()) transaction.delete(range.from, range.to);
        editor.view.dispatch(transaction);
      },
      focusAnnotation,
      hasAnnotation(annotationId) {
        return editor ? findAnnotationPosition(editor, annotationId) !== null : false;
      },
    }),
    [editor, focusAnnotation],
  );

  return (
    <div className="annotation-prompt-editor relative">
      <EditorContent editor={editor} />
      {editor?.isEmpty ? (
        <div className="pointer-events-none absolute inset-0 text-sm leading-[1.55] text-muted-foreground">
          {placeholder}
        </div>
      ) : null}
    </div>
  );
});
