import type { NodeFlowNode } from "@repo/shared";
import type { Editor } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { useNodeFlowUI } from "./context";
import { isComposingKey } from "./ime-keyboard";
import {
  createNodeFlowTextPaste,
  NODE_FLOW_TEXT_LIMIT,
  nodeFlowDocumentToText,
  nodeFlowTextToDocument,
  readNodeFlowTextClipboard,
} from "./text-document";
import { createNodeFlowTextDraft } from "./text-draft";
import { textNodeTypeClass } from "./text-node";
import { clearNodeFlowDraft, reportNodeFlowDraft } from "./uncommitted-drafts";
import { nodeFlowWheelGuard } from "./wheel-guard";

export function NodeFlowTextEditor({ node, onClose }: { node: NodeFlowNode; onClose: () => void }) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const [draft] = useState(() => createNodeFlowTextDraft(node.text || ""));
  const [initialDocument] = useState(() => nodeFlowTextToDocument(node.text || ""));
  const [state, setState] = useState(draft.read);
  const [rejected, setRejected] = useState(false);
  const live = useRef({ ui, nodeId: node.id });
  live.current = { ui, nodeId: node.id };
  const mounted = useRef(true);
  const editorRef = useRef<Editor | null>(null);
  const reportId = useRef(Symbol(node.id));
  const closeAfterComposition = useRef(false);
  const publish = () => setState(draft.read());
  const commit = () => {
    const current = live.current;
    const result = draft.commit(
      (text) => current.ui.onUpdateNode(current.nodeId, { text }),
      current.ui.disabled,
    );
    setRejected(result === "rejected");
    publish();
    return result;
  };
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
    ],
    enableInputRules: false,
    enablePasteRules: false,
    content: initialDocument,
    editorProps: {
      attributes: {
        class: cn(textNodeTypeClass, "min-h-full cursor-text outline-hidden"),
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": t("p1.textContent"),
      },
      handlePaste(view, event) {
        event.preventDefault();
        const text = readNodeFlowTextClipboard(event.clipboardData);
        if (text === null) return true;
        const slice = createNodeFlowTextPaste(view.state.schema, text);
        view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView());
        return true;
      },
      handleDOMEvents: {
        compositionstart() {
          draft.setComposing(true);
          return false;
        },
        compositionend() {
          queueMicrotask(() => {
            if (!mounted.current) return;
            draft.setComposing(false);
            const current = editorRef.current;
            if (current) draft.edit(nodeFlowDocumentToText(current.state.doc));
            commit();
            if (closeAfterComposition.current) closeRef.current(false);
          });
          return false;
        },
      },
    },
    onUpdate({ editor: current }) {
      draft.edit(nodeFlowDocumentToText(current.state.doc));
      if (current.view.composing || draft.read().composing) {
        publish();
        return;
      }
      commit();
    },
  });
  editorRef.current = editor;
  useEffect(() => {
    editor?.commands.focus("end", { scrollIntoView: false });
  }, [editor]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const uncommitted = state.dirty;
  useEffect(() => {
    const id = reportId.current;
    const callback = ui.onUncommittedDraftChange;
    reportNodeFlowDraft(callback, id, uncommitted);
    return () => clearNodeFlowDraft(callback, id);
  }, [ui.onUncommittedDraftChange, uncommitted]);
  useEffect(() => {
    if (!uncommitted) return;
    const protectDraft = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", protectDraft);
    return () => window.removeEventListener("beforeunload", protectDraft);
  }, [uncommitted]);
  const close = (returnFocus: boolean) => {
    if (editor?.view.composing || draft.read().composing) {
      closeAfterComposition.current = true;
      return;
    }
    closeAfterComposition.current = false;
    const result = commit();
    if (result !== "clean" && result !== "saved") return;
    onClose();
    if (returnFocus)
      document
        .querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(node.id)}"]`)
        ?.focus({ preventScroll: true });
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  const error = state.tooLong
    ? t("p1.textTooLong", { count: NODE_FLOW_TEXT_LIMIT })
    : rejected || (uncommitted && ui.disabled)
      ? t("saveConflict")
      : null;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the editor inside owns the textbox role.
    <div
      ref={nodeFlowWheelGuard}
      data-text-node-editor
      className="nodrag nopan nowheel absolute inset-0 z-10 cursor-text overflow-y-auto overscroll-contain rounded-[16px] bg-muted ring-1 ring-foreground/50"
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close(false);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key !== "Escape" || isComposingKey(event.nativeEvent)) return;
        event.preventDefault();
        close(true);
      }}
    >
      <EditorContent editor={editor} className="min-h-full" />
      {state.text === "" && (
        <p
          aria-hidden
          className={cn(
            textNodeTypeClass,
            "pointer-events-none absolute inset-x-0 top-0 text-muted-foreground",
          )}
        >
          {t("p1.textEditorPlaceholder")}
        </p>
      )}
      {error && (
        <p role="alert" className="sticky bottom-0 bg-muted px-4 py-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
