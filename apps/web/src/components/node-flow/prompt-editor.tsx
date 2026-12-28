import { ImageIcon } from "@phosphor-icons/react";
import type { NodeFlowPromptPart } from "@repo/shared";
import { type Editor, Extension, type JSONContent, Node } from "@tiptap/core";
import { NodeSelection, Plugin } from "@tiptap/pm/state";
import {
  EditorContent,
  type NodeViewProps,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  useEditor,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { ComposerReferenceChipView } from "@/components/canvas/composer-reference-chip";
import { isComposingKey } from "@/lib/ime-keyboard";
import { moveNodeFlowPromptChip } from "@/lib/node-flow-prompt-chip-move";
import {
  createPromptAtomBackspace,
  createPromptMentionCancellation,
  createPromptPasteSlice,
  createPromptSyncTransaction,
  documentToPromptParts,
  PROMPT_ASSET_NODE,
  PROMPT_IMAGE_SLOT_NODE,
  PROMPT_REFERENCE_NODE,
  type PromptMentionRange,
  previewPromptTransaction,
  promptPartsToDocument,
  promptTransactionWithinCapacity,
} from "@/lib/node-flow-prompt-document";
import { createPromptSuggestionPlugin } from "@/lib/node-flow-prompt-suggestion";
import { type NodeFlowReference, serializeNodeFlowPrompt } from "@/lib/node-flow-references";
import { NodeFlowMentionPicker, type NodeFlowMentionSelection } from "./mention-picker";
import {
  advanceImageSlotParse,
  type ImageSlotBinding,
  type ImageSlotParseState,
  resolveImageSlotBinding,
} from "./prompt-image-slot-presentation";
import { clearNodeFlowDraft, reportNodeFlowDraft } from "./uncommitted-drafts";

const PROMPT_CLASS =
  "min-h-[72px] w-full whitespace-pre-wrap border-none bg-transparent text-sm leading-relaxed text-foreground outline-hidden [overflow-wrap:anywhere]";

const ReferenceContext = createContext<{
  references: readonly NodeFlowReference[];
  disabled: boolean;
  visible: boolean;
  slotParseEpoch: number;
}>({ references: [], disabled: false, visible: true, slotParseEpoch: 0 });

function PromptChip({
  id,
  title,
  src,
  selected,
  editor,
  deleteNode,
  ...props
}: Pick<NodeViewProps, "selected" | "editor" | "deleteNode"> & {
  id: string;
  title: string;
  src?: string;
} & Record<`data-${string}`, string | undefined>) {
  const { disabled, visible } = useContext(ReferenceContext);
  const locked = disabled || !editor.isEditable;
  return (
    <NodeViewWrapper
      as="span"
      className="inline-block pr-1 pl-0.5 align-middle"
      contentEditable={false}
    >
      {visible && (
        <ComposerReferenceChipView
          attrs={{
            id,
            url: src ?? "",
            uploadedUrl: "",
            label: title,
            pending: false,
            uploadState: "ready",
          }}
          src={src ?? ""}
          fallback={<ImageIcon className="h-3.5 w-3.5 text-muted-foreground" />}
          selected={selected}
          disabled={locked}
          onRemove={() => {
            if (!locked) deleteNode();
          }}
          {...props}
        />
      )}
    </NodeViewWrapper>
  );
}

function ReferenceChip({ node, ...view }: NodeViewProps) {
  const { t } = useTranslation("nodeFlow");
  const { references } = useContext(ReferenceContext);
  const reference = references.find((item) => item.nodeId === node.attrs.nodeId);
  return (
    <PromptChip
      selected={view.selected}
      editor={view.editor}
      deleteNode={view.deleteNode}
      id={node.attrs.nodeId}
      title={reference?.title || t("promptEditor.referenceLabel")}
      src={reference?.media?.url}
      data-reference-node-id={node.attrs.nodeId}
    />
  );
}

function AssetChip({ node, ...view }: NodeViewProps) {
  const { t } = useTranslation("nodeFlow");
  return (
    <PromptChip
      selected={view.selected}
      editor={view.editor}
      deleteNode={view.deleteNode}
      id={node.attrs.assetId}
      title={node.attrs.title || t("promptEditor.referenceLabel")}
      src={node.attrs.previewUrl ?? node.attrs.media?.url}
      data-reference-asset-id={node.attrs.assetId}
    />
  );
}

function ImageSlotChip({ node, ...view }: NodeViewProps) {
  const { t } = useTranslation("nodeFlow");
  const { references, slotParseEpoch } = useContext(ReferenceContext);
  const binding = useRef<ImageSlotBinding | null>(null);
  binding.current = resolveImageSlotBinding(
    binding.current,
    slotParseEpoch,
    node.attrs.number,
    references,
  );
  const reference = references.find((item) => item.nodeId === binding.current?.nodeId);
  return (
    <PromptChip
      selected={view.selected}
      editor={view.editor}
      deleteNode={view.deleteNode}
      id={`image-slot-${node.attrs.number}`}
      title={reference?.title || t("promptEditor.imageSlot", { number: node.attrs.number })}
      src={reference?.media?.url}
      data-reference-node-id={binding.current.nodeId ?? undefined}
    />
  );
}

const ImageSlotNode = Node.create({
  name: PROMPT_IMAGE_SLOT_NODE,
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({ number: { default: null } }),
  parseHTML: () => [],
  renderHTML: () => ["span", { "data-prompt-image-slot": "" }],
  addNodeView: () => ReactNodeViewRenderer(ImageSlotChip),
});

const AssetNode = Node.create({
  name: PROMPT_ASSET_NODE,
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({
    assetId: { default: null },
    title: { default: "" },
    media: { default: null },
    previewUrl: { default: undefined },
  }),
  parseHTML: () => [],
  renderHTML: () => ["span", { "data-prompt-asset": "" }],
  addNodeView: () => ReactNodeViewRenderer(AssetChip),
});

const ReferenceNode = Node.create({
  name: PROMPT_REFERENCE_NODE,
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({ nodeId: { default: null } }),
  // References are persisted as JSON only. Pasted HTML can never mint a reference.
  parseHTML: () => [],
  renderHTML: () => ["span", { "data-prompt-reference": "" }],
  addNodeView: () => ReactNodeViewRenderer(ReferenceChip),
  addKeyboardShortcuts() {
    return {
      Backspace: () => {
        if (this.editor.view.composing) return false;
        const transaction = createPromptAtomBackspace(this.editor.state);
        if (!transaction) return false;
        this.editor.view.dispatch(transaction);
        return true;
      },
    };
  },
});

/**
 * Alt+Arrow moves a selected chip one sibling (RF08). Handle it in the editor because focus
 * returns outside chip DOM. Consume the chord even at boundaries to prevent history or word
 * movement from losing NodeSelection. Other selections retain default behavior.
 */
const chipMoveKeyboardExtension = Extension.create({
  name: "nodeFlowPromptChipMoveKeys",
  addKeyboardShortcuts() {
    const move = (direction: -1 | 1) => {
      const { selection } = this.editor.state;
      if (!(selection instanceof NodeSelection)) return false;
      const type = selection.node.type.name;
      if (type !== PROMPT_REFERENCE_NODE && type !== PROMPT_ASSET_NODE) return false;
      moveNodeFlowPromptChip(this.editor, selection.from, direction);
      return true;
    };
    return {
      "Alt-ArrowLeft": () => move(-1),
      "Alt-ArrowRight": () => move(1),
    };
  },
});

export interface NodeFlowPromptEditorProps {
  nodeId: string;
  prompt: string;
  promptParts?: readonly NodeFlowPromptPart[];
  references: readonly NodeFlowReference[];
  disabled?: boolean;
  visible?: boolean;
  ariaLabel: string;
  placeholder?: string;
  onChange: (value: { prompt: string; promptParts: NodeFlowPromptPart[] }) => boolean;
  onUncommittedDraftChange?: (dirty: boolean) => void;
  onSubmit?: () => void;
  onCreateSubject?: (name: string) => void;
}

interface MentionRange extends PromptMentionRange {
  query: string;
  rect: DOMRect;
}

export function NodeFlowPromptEditor(props: NodeFlowPromptEditorProps) {
  const {
    nodeId,
    prompt,
    promptParts,
    references,
    disabled = false,
    visible = true,
    ariaLabel,
    placeholder,
    onUncommittedDraftChange,
  } = props;
  const live = useRef(props);
  live.current = props;
  const slotParse = useRef<ImageSlotParseState>({
    epoch: 0,
    visible,
    hasImages: references.some((item) => item.type === "image" && item.media),
    edited: false,
  });
  const [slotParseEpoch, setSlotParseEpoch] = useState(0);
  const latestPrompt = useRef(prompt);
  const refreshSlotParse = useCallback(
    (
      externalPromptChanged = false,
      next = {
        visible: live.current.visible !== false,
        hasImages: live.current.references.some((item) => item.type === "image" && item.media),
      },
    ) => {
      const updated = advanceImageSlotParse(slotParse.current, next, externalPromptChanged);
      slotParse.current = updated;
      setSlotParseEpoch(updated.epoch);
    },
    [],
  );
  const [mention, setMention] = useState<MentionRange | null>(null);
  const pendingMention = useRef<MentionRange | null>(null);
  const dismissedFrom = useRef<number | null>(null);
  const pickerActions = useRef<{ onKeyDown: (event: KeyboardEvent) => boolean } | null>(null);
  const reportId = useRef(Symbol(nodeId));
  const updateMention = useCallback((next: MentionRange | null) => {
    pendingMention.current = next;
    setMention(next);
  }, []);
  const initialDocument = promptPartsToDocument(prompt, promptParts);
  const initialKey = JSON.stringify(documentToPromptParts(initialDocument));
  const accepted = useRef<{ nodeId: string; document: JSONContent; key: string }>({
    nodeId,
    document: initialDocument,
    key: initialKey,
  });
  if (accepted.current.nodeId !== nodeId) {
    accepted.current = { nodeId, document: initialDocument, key: initialKey };
    pendingMention.current = null;
    dismissedFrom.current = null;
  }
  const [dirty, setDirty] = useState(false);
  const [composing, setComposing] = useState(false);
  const [empty, setEmpty] = useState(initialDocument.content?.[0]?.content?.length === 0);
  const compositionCommitFrame = useRef<number | null>(null);
  const commitPrompt = useRef((editorInstance: Editor) => {
    if (editorInstance.isDestroyed) return;
    const document = editorInstance.getJSON();
    const parts = documentToPromptParts(document);
    const key = JSON.stringify(parts);
    if (accepted.current.nodeId === live.current.nodeId && accepted.current.key === key) {
      setDirty(false);
      return;
    }
    const nextPrompt = serializeNodeFlowPrompt(parts, live.current.references);
    const committed = live.current.onChange({ prompt: nextPrompt, promptParts: parts });
    if (!committed) {
      setDirty(true);
      return;
    }
    latestPrompt.current = nextPrompt;
    slotParse.current.edited = true;
    accepted.current = { nodeId: live.current.nodeId, document, key };
    setDirty(false);
    setEmpty(editorInstance.isEmpty);
  }).current;
  const scheduleCompositionCommit = useRef((editorInstance: Editor) => {
    if (compositionCommitFrame.current !== null)
      cancelAnimationFrame(compositionCommitFrame.current);
    compositionCommitFrame.current = requestAnimationFrame(() => {
      compositionCommitFrame.current = null;
      // ProseMirror clears composing after compositionend; commit only once the IME is done.
      if (editorInstance.view.composing) return;
      commitPrompt(editorInstance);
    });
  }).current;
  const suggestionLifecycle = useRef({ ready: false, frame: null as number | null });
  const suggestion = useRef(
    Extension.create({
      name: "nodeFlowPromptSuggestion",
      onCreate() {
        suggestionLifecycle.current.ready = false;
        suggestionLifecycle.current.frame = requestAnimationFrame(() => {
          suggestionLifecycle.current.frame = null;
          suggestionLifecycle.current.ready = !this.editor.isDestroyed;
        });
      },
      onDestroy() {
        suggestionLifecycle.current.ready = false;
        if (suggestionLifecycle.current.frame !== null)
          cancelAnimationFrame(suggestionLifecycle.current.frame);
      },
      addProseMirrorPlugins() {
        const editor = this.editor;
        return [
          createPromptSuggestionPlugin(editor, {
            ready: () => suggestionLifecycle.current.ready,
            onChange(match) {
              if (!match || live.current.disabled || live.current.visible === false) {
                if (!match) dismissedFrom.current = null;
                updateMention(null);
                return;
              }
              if (dismissedFrom.current === match.from) {
                updateMention(null);
                return;
              }
              const coordinates = editor.view.coordsAtPos(match.from);
              updateMention({
                ...match,
                rect: new DOMRect(
                  coordinates.left,
                  coordinates.top,
                  0,
                  coordinates.bottom - coordinates.top,
                ),
              });
            },
            onKeyDown({ event }) {
              if (!pendingMention.current) return false;
              if (
                event.key === "ArrowDown" ||
                event.key === "ArrowUp" ||
                event.key === "Enter" ||
                event.key === "Tab"
              ) {
                return pickerActions.current?.onKeyDown(event) ?? false;
              }
              return false;
            },
            onDismiss(range) {
              dismissedFrom.current = range.from;
              updateMention(null);
            },
          }),
        ];
      },
    }),
  ).current;
  const capacity = useRef(
    Extension.create({
      name: "nodeFlowPromptCapacity",
      addProseMirrorPlugins: () => [
        new Plugin({
          filterTransaction(transaction) {
            return promptTransactionWithinCapacity(transaction, live.current.references);
          },
        }),
      ],
    }),
  ).current;
  const acceptance = useRef(
    Extension.create({
      name: "nodeFlowPromptAcceptance",
      onDestroy() {
        if (compositionCommitFrame.current !== null)
          cancelAnimationFrame(compositionCommitFrame.current);
        compositionCommitFrame.current = null;
      },
      addProseMirrorPlugins() {
        const editor = this.editor;
        return [
          new Plugin({
            props: {
              handleDOMEvents: {
                compositionstart: () => {
                  setComposing(true);
                  return false;
                },
                compositionend: () => {
                  setComposing(false);
                  scheduleCompositionCommit(editor);
                  return false;
                },
              },
            },
          }),
        ];
      },
      dispatchTransaction({ transaction, next }) {
        if (transaction.getMeta("preventUpdate") || !transaction.docChanged) {
          next(transaction);
          return;
        }
        // IME composition dispatches intermediate transactions (pinyin etc.); committing them
        // would persist partial input. The final transaction after compositionend commits.
        if (this.editor.view.composing) {
          setDirty(true);
          setEmpty(this.editor.isEmpty);
          scheduleCompositionCommit(this.editor);
          next(transaction);
          return;
        }
        const candidate = previewPromptTransaction(this.editor.state, transaction);
        if (!candidate) {
          next(transaction);
          return;
        }
        const parts = documentToPromptParts(candidate.doc.toJSON());
        const nextPrompt = serializeNodeFlowPrompt(parts, live.current.references);
        const committed = live.current.onChange({
          prompt: nextPrompt,
          promptParts: parts,
        });
        if (!committed) {
          // Reject before applying the transaction: the current document, selection and
          // history stay intact, including selected-text replacements and undo/redo.
          // Redraw that same state if a native browser edit already changed the DOM.
          this.editor.view.updateState(this.editor.state);
          setDirty(
            JSON.stringify(documentToPromptParts(this.editor.getJSON())) !== accepted.current.key,
          );
          return;
        }
        latestPrompt.current = nextPrompt;
        slotParse.current.edited = true;
        next(transaction);
        const document = this.editor.getJSON();
        accepted.current = {
          nodeId: live.current.nodeId,
          document,
          key: JSON.stringify(documentToPromptParts(document)),
        };
        setDirty(false);
        setEmpty(this.editor.isEmpty);
      },
    }),
  ).current;
  const editor = useEditor(
    {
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
        ReferenceNode,
        AssetNode,
        ImageSlotNode,
        suggestion,
        capacity,
        acceptance,
        chipMoveKeyboardExtension,
      ],
      content: initialDocument,
      editable: !disabled && visible,
      editorProps: {
        scrollThreshold: 24,
        scrollMargin: 32,
        attributes: {
          class: PROMPT_CLASS,
          "aria-label": ariaLabel,
          role: "textbox",
          "aria-multiline": "true",
        },
        handlePaste(view, event) {
          if (live.current.disabled || live.current.visible === false) return true;
          const text = event.clipboardData?.getData("text/plain");
          event.preventDefault();
          if (!text) return true;
          try {
            const slice = createPromptPasteSlice(view.state.schema, text);
            view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView());
          } catch {
            // Keep the current draft intact when the paste exceeds prompt capacity.
          }
          return true;
        },
        handleDrop: () => true,
        handleKeyDown(view, event) {
          if (live.current.disabled || live.current.visible === false) return false;
          slotParse.current.edited = true;
          if (
            event.key !== "Enter" ||
            !(event.metaKey || event.ctrlKey) ||
            event.repeat ||
            view.composing ||
            isComposingKey(event) ||
            pendingMention.current ||
            !live.current.onSubmit
          )
            return false;
          event.preventDefault();
          live.current.onSubmit();
          return true;
        },
      },
    },
    [nodeId],
  );

  useLayoutEffect(() => {
    refreshSlotParse(false, {
      visible,
      hasImages: references.some((item) => item.type === "image" && item.media),
    });
  }, [references, visible, refreshSlotParse]);

  useLayoutEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled && visible, false);
    editor.setOptions({
      editorProps: {
        attributes: {
          class: PROMPT_CLASS,
          "aria-label": ariaLabel,
          role: "textbox",
          "aria-multiline": "true",
        },
      },
    });
    if (disabled || !visible) {
      dismissedFrom.current = null;
      setComposing(false);
      updateMention(null);
      setEmpty(editor.isEmpty);
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && editor.view.dom.contains(focused)) focused.blur();
    }
  }, [editor, disabled, visible, ariaLabel, updateMention]);

  useEffect(() => {
    if (!editor) return;
    const nextDocument = promptPartsToDocument(prompt, promptParts);
    const nextKey = JSON.stringify(documentToPromptParts(nextDocument));
    if (prompt !== latestPrompt.current || nextKey !== accepted.current.key) {
      refreshSlotParse(true);
    }
    latestPrompt.current = prompt;
    // An unchanged save echo or reference renumbering must preserve local picker UI.
    if (nextKey === accepted.current.key) return;
    const synchronization = createPromptSyncTransaction(editor.state, nextDocument);
    if (synchronization) {
      editor.view.dispatch(synchronization.setMeta("preventUpdate", true));
    }
    setEmpty(editor.isEmpty);
    const currentDocument = editor.getJSON();
    const currentKey = JSON.stringify(documentToPromptParts(currentDocument));
    accepted.current = {
      nodeId: live.current.nodeId,
      document: currentKey === nextKey ? currentDocument : nextDocument,
      key: nextKey,
    };
    setDirty(currentKey !== nextKey);
  }, [editor, prompt, promptParts, refreshSlotParse]);

  const visualEmpty = empty && !composing && !dirty;

  useEffect(() => {
    if (!onUncommittedDraftChange) return;
    const id = reportId.current;
    reportNodeFlowDraft(onUncommittedDraftChange, id, dirty);
    return () => clearNodeFlowDraft(onUncommittedDraftChange, id);
  }, [dirty, onUncommittedDraftChange]);

  const closeMention = (reason: "escape" | "outside") => {
    if (!editor) {
      updateMention(null);
      return;
    }
    dismissedFrom.current = pendingMention.current?.from ?? null;
    updateMention(null);
    setEmpty(editor.isEmpty);
    if (reason === "escape" && live.current.visible !== false && !live.current.disabled) {
      editor.commands.focus();
    }
  };

  return (
    <ReferenceContext value={{ references, disabled, visible, slotParseEpoch }}>
      <div className="nodrag nopan nowheel relative" data-prompt-editor data-node-id={nodeId}>
        <EditorContent editor={editor} className="max-h-40 overflow-y-auto overscroll-contain" />
        {visualEmpty && placeholder && (
          <div
            className="pointer-events-none absolute inset-0 text-sm leading-relaxed text-muted-foreground"
            aria-hidden="true"
          >
            {placeholder}
          </div>
        )}
        <NodeFlowMentionPicker
          open={visible && mention !== null}
          anchorRect={mention?.rect ?? null}
          externalQuery={mention?.query ?? ""}
          actionsRef={pickerActions}
          references={references}
          disabled={disabled || !visible}
          onClose={closeMention}
          onCreateSubject={props.onCreateSubject}
          onSelect={(reference: NodeFlowMentionSelection) => {
            const activeMention = pendingMention.current;
            if (
              !editor ||
              !activeMention ||
              live.current.disabled ||
              live.current.visible === false
            )
              return;
            if (!createPromptMentionCancellation(editor.state, activeMention)) return;
            // A subject expands to one asset chip per image reference, inserted in a single edit.
            if (reference.type === "subject") {
              if (reference.parts.length === 0) return;
              const previousDocument = editor.state.doc;
              editor.commands.insertContentAt({ from: activeMention.from, to: activeMention.to }, [
                ...reference.parts.map((part) => ({
                  type: PROMPT_ASSET_NODE,
                  attrs: {
                    assetId: part.assetId,
                    title: part.title,
                    media: { ...part.media },
                    ...(part.previewUrl ? { previewUrl: part.previewUrl } : {}),
                  },
                })),
                { type: "text", text: " " },
              ]);
              if (!editor.state.doc.eq(previousDocument)) editor.commands.focus();
              return;
            }
            const content =
              reference.type === "asset"
                ? {
                    type: PROMPT_ASSET_NODE,
                    attrs: {
                      assetId: reference.assetId,
                      title: reference.title,
                      media: { ...reference.media },
                      ...(reference.previewUrl ? { previewUrl: reference.previewUrl } : {}),
                    },
                  }
                : { type: PROMPT_REFERENCE_NODE, attrs: { nodeId: reference.nodeId } };
            const previousDocument = editor.state.doc;
            editor.commands.insertContentAt({ from: activeMention.from, to: activeMention.to }, [
              content,
              { type: "text", text: " " },
            ]);
            // A rejected insertion must keep search focus: blur would dismiss and delete @.
            if (!editor.state.doc.eq(previousDocument)) editor.commands.focus();
          }}
        />
      </div>
    </ReferenceContext>
  );
}
