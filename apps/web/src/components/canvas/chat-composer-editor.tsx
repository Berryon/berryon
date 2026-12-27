import { type Editor, Extension, type JSONContent, Mark } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import { EditorContent, useEditorState, useEditor as useTiptapEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { MentionItem } from "@/hooks/use-mention-items";
import { focusComposerEditor } from "@/lib/composer-focus";
import { isComposingKey } from "@/lib/ime-keyboard";
import type { ComposerPinCommands } from "@/stores/use-composer-pins";
import type { AppendInspiration } from "./agent-inspiration";
import {
  buildComposerReferenceContent,
  removeUnsupportedComposerSkills,
  type SerializedComposerDocument,
  serializeComposerDocument,
} from "./chat-composer-document";
import {
  type ComposerSubmitIntent,
  getComposerSubmitIntent,
  getImmutableComposerNodes,
} from "./chat-composer-intent";
import { COMPOSER_PIN_NODE, ComposerPinNode } from "./chat-composer-pin-node";
import { type ComposerReferenceAttrs, ComposerReferenceNode } from "./chat-composer-reference-node";
import { type ComposerSkillAttrs, ComposerSkillNode } from "./chat-composer-skill-node";
import { planComposerValueSync } from "./chat-composer-value-sync";
import { createMentionExtension, type SuggestionState } from "./mention-extension";
import type { RefImage } from "./reference-image-row";

export interface ChatComposerEditorHandle extends ComposerPinCommands {
  clear: () => void;
  confirmPending: () => SerializedComposerDocument | null;
  focus: (position?: "start" | "end") => void;
  getDocument: () => SerializedComposerDocument | null;
  insertMentionTrigger: () => void;
  insertReferences: (refs: RefImage[], focus?: boolean) => void;
  insertSkill: (skill: ComposerSkillAttrs | null, fromPicker?: boolean) => void;
  appendDirection?: AppendInspiration;
  insertText: (text: string) => void;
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
  onSlashTrigger?: () => void;
  onSubmit: (intent: ComposerSubmitIntent) => void;
  onCancel?: () => void;
  initialDocument?: JSONContent;
  compact?: boolean;
  preserveInlineContent?: boolean;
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
      onSlashTrigger,
      onSubmit,
      onCancel,
      initialDocument,
      compact = false,
      preserveInlineContent = false,
      placeholder,
      value,
    },
    ref,
  ) {
    const lastSyncedValueRef = useRef<string | null>(null);
    const mentionItemsRef = useRef(mentionItems);
    const callbacksRef = useRef({
      getReferenceLabel,
      onBlur,
      onChange,
      onFocus,
      onSlashTrigger,
      onSubmit,
      onCancel,
    });
    callbacksRef.current = {
      getReferenceLabel,
      onBlur,
      onChange,
      onFocus,
      onSlashTrigger,
      onSubmit,
      onCancel,
    };
    mentionItemsRef.current = mentionItems;
    const suggestionStateRef = useRef<SuggestionState>({ isOpen: false });
    const mentionExtension = useRef(
      createMentionExtension({
        getItems: () => mentionItemsRef.current,
        suggestionState: suggestionStateRef.current,
        onSelect: ({ editor: currentEditor, item, range }) => {
          const resolvedUrl =
            "sourceUrl" in item && typeof item.sourceUrl === "string" && item.sourceUrl
              ? item.sourceUrl
              : item.thumbnailUrl;
          const attrs = buildReferenceAttrs(
            currentEditor.state.doc,
            [
              {
                id: item.id,
                src: resolvedUrl,
                uploadedSrc: resolvedUrl,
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
        Extension.create({
          name: "preserveComposerInlineContent",
          addProseMirrorPlugins() {
            if (!preserveInlineContent) return [];
            return [
              new Plugin({
                filterTransaction(transaction, state) {
                  return (
                    !transaction.docChanged ||
                    JSON.stringify(getImmutableComposerNodes(state.doc.toJSON())) ===
                      JSON.stringify(getImmutableComposerNodes(transaction.doc.toJSON()))
                  );
                },
              }),
            ];
          },
        }),
        Mark.create({
          name: "inspiration",
          inclusive: false,
          addAttributes: () => ({
            original: { default: null, rendered: false },
            intent: { default: null, rendered: false },
          }),
          renderHTML: () => ["span", {}, 0],
        }),
        mentionExtension,
        ComposerReferenceNode,
        ComposerSkillNode,
        ComposerPinNode,
      ],
      content: initialDocument ? removeUnsupportedComposerSkills(initialDocument) : value || "",
      editable: !disabled,
      autofocus: compact ? "end" : false,
      editorProps: {
        attributes: {
          "data-agent-composer-input": "true",
          "aria-label": placeholder,
          class: compact
            ? "min-h-7 max-h-32 w-full overflow-y-auto border-none bg-transparent text-xs leading-7 text-foreground outline-hidden [&_button]:hidden"
            : "min-h-[96px] max-h-40 w-full overflow-y-auto border-none bg-transparent text-sm leading-relaxed text-foreground outline-hidden",
        },
        handleTextInput: (view, from, _to, text) => {
          if (
            text === "/" &&
            !suggestionStateRef.current.isOpen &&
            callbacksRef.current.onSlashTrigger
          ) {
            const $from = view.state.doc.resolve(from);
            const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc");
            if (textBefore.length === 0 || /\s$/.test(textBefore)) {
              queueMicrotask(() => callbacksRef.current.onSlashTrigger?.());
            }
          }
          return false;
        },
        handleKeyDown: (_view, event) => {
          if (
            event.key === "Escape" &&
            !isComposingKey(event) &&
            !suggestionStateRef.current.isOpen &&
            callbacksRef.current.onCancel
          ) {
            event.preventDefault();
            callbacksRef.current.onCancel();
            return true;
          }
          const intent = getComposerSubmitIntent(event, suggestionStateRef.current.isOpen);
          if (!intent) return false;
          event.preventDefault();
          if (intent !== "ignore") callbacksRef.current.onSubmit(intent);
          return true;
        },
      },
      onUpdate: ({ editor: currentEditor }) => {
        callbacksRef.current.onChange(serializeComposerDocument(currentEditor.getJSON()));
      },
      onBlur: () => {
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
      if (!editor || initialDocument) return;
      const plan = planComposerValueSync({
        lastSyncedValue: lastSyncedValueRef.current,
        editorText: serializeComposerDocument(editor.getJSON()).text,
        value,
      });
      lastSyncedValueRef.current = plan.lastSyncedValue;
      if (plan.applyValue) editor.commands.setContent(value || "");
    }, [editor, initialDocument, value]);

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
        insertSkill(skill, fromPicker = false) {
          if (!editor) return;
          const transaction = editor.state.tr;
          // Replace the trigger and the old chip atomically. Publishing an empty
          // draft between these edits can leave React out of sync with TipTap.
          if (fromPicker && transaction.selection.empty) {
            const { $from } = transaction.selection;
            const prefix = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc");
            if (/(?:^|\s)\/$/.test(prefix)) transaction.delete($from.pos - 1, $from.pos);
          }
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
          // The picker unmounts its focused button before the next frame.
          if (fromPicker) editor.view.focus();
          else focusComposerEditor(editor);
        },
        appendDirection(text, intent) {
          if (!editor?.isEditable || editor.view.composing || !text) return false;
          const end = editor.state.doc.content.size - 1;
          const prefix = editor.isEmpty ? "" : " ";
          const mark = editor.schema.marks.inspiration.create({ original: text, intent });
          editor.view.dispatch(
            editor.state.tr
              .insertText(prefix + text, end, end)
              .addMark(end + prefix.length, end + prefix.length + text.length, mark),
          );
          focusComposerEditor(editor, "end");
          return true;
        },
        insertText(text) {
          if (!editor || !text) return;
          editor.commands.insertContent(text);
          focusComposerEditor(editor);
        },
        restore(document) {
          if (!editor) return;
          const restored = removeUnsupportedComposerSkills(document.editorJson);
          editor.commands.setContent(restored);
          callbacksRef.current.onChange(serializeComposerDocument(restored));
        },
        insert(pin) {
          if (!editor) return;
          const node = editor.schema.nodes[COMPOSER_PIN_NODE].create({ ...pin, number: 0 });
          const transaction = editor.state.tr.insert(editor.state.doc.content.size - 1, [
            editor.schema.text(" "),
            node,
          ]);
          editor.view.dispatch(transaction);
        },
        update(pinId, patch) {
          updatePinNodes(editor, pinId, (attrs) => ({ ...attrs, ...patch }));
        },
        remove(pinId) {
          updatePinNodes(editor, pinId, null);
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

function updatePinNodes(
  editor: Editor | null,
  pinId: string,
  next: ((attrs: Record<string, unknown>) => Record<string, unknown>) | null,
) {
  if (!editor) return;
  const transaction = editor.state.tr;
  const matches: Array<{ position: number; size: number; attrs: Record<string, unknown> }> = [];
  editor.state.doc.descendants((node, position) => {
    if (node.type.name === COMPOSER_PIN_NODE && node.attrs.pinId === pinId)
      matches.push({ position, size: node.nodeSize, attrs: node.attrs });
  });
  for (const match of matches.reverse()) {
    if (next) transaction.setNodeMarkup(match.position, undefined, next(match.attrs));
    else transaction.delete(match.position, match.position + match.size);
  }
  if (transaction.docChanged) editor.view.dispatch(transaction);
}

function confirmPendingNodes(editor: Editor) {
  const transaction = editor.state.tr;
  editor.state.doc.descendants((node, position) => {
    if (node.type.name !== "composerReference" || node.attrs.pending !== true) return;
    transaction.setNodeMarkup(position, undefined, { ...node.attrs, pending: false });
  });
  if (transaction.docChanged) editor.view.dispatch(transaction);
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
