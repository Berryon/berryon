import type { Editor } from "@tiptap/core";
import { Fragment, type Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { EditorContent, useEditorState, useEditor as useTiptapEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { MentionItem } from "@/hooks/use-mention-items";
import { focusComposerEditor } from "@/lib/composer-focus";
import {
  buildComposerReferenceContent,
  type SerializedComposerDocument,
  serializeComposerDocument,
} from "./chat-composer-document";
import { type ComposerReferenceAttrs, ComposerReferenceNode } from "./chat-composer-reference-node";
import { ComposerSkillNode } from "./chat-composer-skill-node";
import { createMentionExtension, type SuggestionState } from "./mention-extension";
import type { RefImage } from "./reference-image-row";

export interface ChatComposerEditorHandle {
  clear: () => void;
  confirmPending: () => SerializedComposerDocument | null;
  focus: (position?: "start" | "end") => void;
  getDocument: () => SerializedComposerDocument | null;
  insertMentionTrigger: () => void;
  insertReferences: (refs: RefImage[], focus?: boolean) => void;
  insertSkill: (skill: { skillId: string; title: string } | null) => void;
  insertText: (text: string) => void;
  replacePendingReferences: (refs: RefImage[]) => void;
  restore: (document: SerializedComposerDocument) => void;
  updateReference: (id: string, patch: Partial<ComposerReferenceAttrs>) => void;
}

interface ChatComposerEditorProps {
  disabled: boolean;
  getReferenceLabel: (index: number) => string;
  mentionItems: MentionItem[];
  onBlur: () => void;
  onChange: (document: SerializedComposerDocument) => void;
  onFocus: () => void;
  onSubmit: () => void;
  placeholder: string;
  value: string;
}

export const ChatComposerEditor = forwardRef<ChatComposerEditorHandle, ChatComposerEditorProps>(
  function ChatComposerEditor(
    {
      disabled,
      getReferenceLabel,
      mentionItems,
      onBlur,
      onChange,
      onFocus,
      onSubmit,
      placeholder,
      value,
    },
    ref,
  ) {
    const internalUpdateRef = useRef(false);
    const lastBlurSelectionRef = useRef(1);
    const mentionItemsRef = useRef(mentionItems);
    const callbacksRef = useRef({ getReferenceLabel, onBlur, onChange, onFocus, onSubmit });
    callbacksRef.current = { getReferenceLabel, onBlur, onChange, onFocus, onSubmit };
    mentionItemsRef.current = mentionItems;
    const suggestionStateRef = useRef<SuggestionState>({ isOpen: false });
    const mentionExtension = useRef(
      createMentionExtension({
        getItems: () => mentionItemsRef.current,
        suggestionState: suggestionStateRef.current,
        onSelect: ({ editor: currentEditor, item, range }) => {
          const attrs = buildReferenceAttrs(
            currentEditor.state.doc,
            [
              {
                id: item.id,
                src: item.thumbnailUrl,
                uploadedSrc: item.thumbnailUrl,
                name: item.name,
                locked: false,
                status: "ready",
              },
            ],
            false,
            callbacksRef.current.getReferenceLabel,
            true,
          );
          currentEditor
            .chain()
            .deleteRange(range)
            .insertContent(buildComposerReferenceContent(attrs))
            .run();
          focusComposerEditor(currentEditor);
          return true;
        },
      }),
    ).current;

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
        mentionExtension,
        ComposerReferenceNode,
        ComposerSkillNode,
      ],
      content: value || "",
      editable: !disabled,
      editorProps: {
        attributes: {
          "data-agent-composer-input": "true",
          class:
            "min-h-[96px] max-h-40 w-full overflow-y-auto border-none bg-transparent text-sm leading-relaxed text-foreground outline-hidden",
        },
        handleKeyDown: (_view, event) => {
          if (suggestionStateRef.current.isOpen) return false;
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.isComposing &&
            event.keyCode !== 229 &&
            !event.repeat
          ) {
            event.preventDefault();
            callbacksRef.current.onSubmit();
            return true;
          }
          return false;
        },
      },
      onUpdate: ({ editor: currentEditor }) => {
        internalUpdateRef.current = true;
        callbacksRef.current.onChange(serializeComposerDocument(currentEditor.getJSON()));
      },
      onBlur: ({ editor: currentEditor }) => {
        lastBlurSelectionRef.current = currentEditor.state.selection.from;
        callbacksRef.current.onBlur();
      },
      onFocus: ({ editor: currentEditor }) => {
        confirmPendingNodes(currentEditor);
        callbacksRef.current.onFocus();
      },
    });

    const isEmpty = useEditorState({
      editor,
      selector: ({ editor: current }) => current?.isEmpty ?? true,
    });

    useEffect(() => {
      editor?.setEditable(!disabled);
    }, [disabled, editor]);

    useEffect(() => {
      if (!editor) return;
      if (internalUpdateRef.current) {
        internalUpdateRef.current = false;
        return;
      }
      const current = serializeComposerDocument(editor.getJSON()).text;
      if (current !== value) {
        editor.commands.setContent(value || "");
      }
    }, [editor, value]);

    useImperativeHandle(
      ref,
      () => ({
        clear() {
          editor?.commands.clearContent(true);
        },
        confirmPending() {
          if (!editor) return null;
          confirmPendingNodes(editor);
          return serializeComposerDocument(editor.getJSON());
        },
        focus(position) {
          if (editor) focusComposerEditor(editor, position);
        },
        getDocument() {
          return editor ? serializeComposerDocument(editor.getJSON()) : null;
        },
        insertMentionTrigger() {
          if (!editor) return;
          editor.commands.insertContent("@");
          focusComposerEditor(editor);
        },
        insertReferences(refs, focus = true) {
          if (!editor) return;
          const attrs = buildReferenceAttrs(
            editor.state.doc,
            refs,
            false,
            callbacksRef.current.getReferenceLabel,
          );
          if (attrs.length === 0) return;
          editor.commands.insertContent(buildComposerReferenceContent(attrs));
          if (focus) focusComposerEditor(editor);
        },
        insertSkill(skill) {
          if (!editor) return;
          const transaction = editor.state.tr;
          const ranges: Array<{ from: number; to: number }> = [];
          transaction.doc.descendants((node, position) => {
            if (node.type.name === "composerSkill") {
              ranges.push({ from: position, to: position + node.nodeSize });
            }
          });
          for (const range of ranges.reverse()) transaction.delete(range.from, range.to);
          if (skill?.skillId) {
            const node = editor.schema.nodes.composerSkill.create(skill);
            const position = Math.min(transaction.selection.from, transaction.doc.content.size);
            transaction.insert(position, node);
          }
          editor.view.dispatch(transaction);
          focusComposerEditor(editor);
        },
        insertText(text) {
          if (!editor || !text) return;
          editor.commands.insertContent(text);
          focusComposerEditor(editor);
        },
        replacePendingReferences(refs) {
          if (!editor) return;
          replacePendingNodes(
            editor,
            refs,
            lastBlurSelectionRef.current,
            callbacksRef.current.getReferenceLabel,
          );
        },
        restore(document) {
          if (!editor) return;
          editor.commands.setContent(document.editorJson);
          callbacksRef.current.onChange(document);
        },
        updateReference(id, patch) {
          if (!editor) return;
          const transaction = editor.state.tr;
          editor.state.doc.descendants((node, position) => {
            if (node.type.name !== "composerReference" || node.attrs.id !== id) return;
            transaction.setNodeMarkup(position, undefined, { ...node.attrs, ...patch });
          });
          if (transaction.docChanged) editor.view.dispatch(transaction);
        },
      }),
      [editor],
    );

    return (
      <div className="relative">
        <EditorContent editor={editor} />
        {isEmpty ? (
          <div className="pointer-events-none absolute inset-0 text-sm leading-relaxed text-muted-foreground">
            {placeholder}
          </div>
        ) : null}
      </div>
    );
  },
);

function confirmPendingNodes(editor: Editor) {
  const transaction = editor.state.tr;
  editor.state.doc.descendants((node, position) => {
    if (node.type.name !== "composerReference" || node.attrs.pending !== true) return;
    transaction.setNodeMarkup(position, undefined, { ...node.attrs, pending: false });
  });
  if (transaction.docChanged) editor.view.dispatch(transaction);
}

function replacePendingNodes(
  editor: Editor,
  refs: RefImage[],
  savedPosition: number,
  getReferenceLabel: (index: number) => string,
) {
  const transaction = editor.state.tr;
  removePendingReferenceNodes(transaction);

  const attrs = buildReferenceAttrs(transaction.doc, refs, true, getReferenceLabel);
  if (attrs.length > 0) {
    const position = Math.max(1, Math.min(savedPosition, transaction.doc.content.size));
    const fragment = Fragment.fromJSON(
      transaction.doc.type.schema,
      buildComposerReferenceContent(attrs),
    );
    transaction.insert(position, fragment);
  }
  if (transaction.docChanged) editor.view.dispatch(transaction);
}

export function removePendingReferenceNodes(transaction: Transaction) {
  const pendingRanges: Array<{ from: number; to: number }> = [];
  transaction.doc.descendants((node, position) => {
    if (node.type.name !== "composerReference" || node.attrs.pending !== true) return;
    const nodeEnd = position + node.nodeSize;
    // Pending references own exactly one editable spacer inserted with the chip.
    const hasTrailingSpacer = transaction.doc.textBetween(nodeEnd, nodeEnd + 1) === " ";
    pendingRanges.push({ from: position, to: nodeEnd + (hasTrailingSpacer ? 1 : 0) });
  });
  for (const range of pendingRanges.reverse()) transaction.delete(range.from, range.to);
}

function buildReferenceAttrs(
  doc: ProseMirrorNode,
  refs: RefImage[],
  pending: boolean,
  getReferenceLabel: (index: number) => string,
  allowExisting = false,
): ComposerReferenceAttrs[] {
  const existingIds = new Set<string>();
  const existingUrls = new Set<string>();
  let confirmedCount = 0;
  doc.descendants((node) => {
    if (node.type.name !== "composerReference" || node.attrs.pending === true) return;
    confirmedCount += 1;
    existingIds.add(String(node.attrs.id));
    const url = node.attrs.uploadedUrl || node.attrs.url;
    if (url) existingUrls.add(String(url));
  });

  return refs
    .filter(
      (item) =>
        allowExisting ||
        (!existingIds.has(item.id) && !existingUrls.has(item.uploadedSrc || item.src)),
    )
    .slice(0, Math.max(0, 8 - confirmedCount))
    .map((item, index) => ({
      id: item.id,
      url: item.src,
      uploadedUrl: item.uploadedSrc ?? "",
      label: item.name?.trim() || getReferenceLabel(confirmedCount + index + 1),
      pending,
      uploadState: item.status === "uploading" || item.status === "failed" ? item.status : "ready",
    }));
}
