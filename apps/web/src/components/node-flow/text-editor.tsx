import type { NodeFlowNode } from "@repo/shared";
import type { Editor } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useNodeFlowUI } from "./context";
import { isComposingKey } from "./ime-keyboard";
import { FlowIcon } from "./reference-icons";
import {
  createNodeFlowTextPaste,
  NODE_FLOW_TEXT_LIMIT,
  nodeFlowDocumentToText,
  nodeFlowTextToDocument,
  readNodeFlowTextClipboard,
} from "./text-document";
import { createNodeFlowTextDraft } from "./text-draft";
import { clearNodeFlowDraft, reportNodeFlowDraft } from "./uncommitted-drafts";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./text-node.css";

const TEXT_TOOLS = [
  ["text-copy", "copy"],
  ["text-h1", "heading1"],
  ["text-h2", "heading2"],
  ["text-h3", "heading3"],
  ["text-paragraph", "paragraph"],
  ["text-bold", "bold"],
  ["text-italic", "italic"],
  ["text-list", "bulletList"],
  ["text-ordered", "orderedList"],
  ["text-rule", "horizontalRule"],
] as const;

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
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const setDialogRef = useCallback((element: HTMLDivElement | null) => {
    dialogRef.current = element;
    return nodeFlowWheelGuard(element);
  }, []);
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
        class: "nf-text-editor-input",
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": t("p1.textContent"),
        "data-placeholder": t("p1.textEditorPlaceholder"),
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
  const close = () => {
    if (editor?.view.composing || draft.read().composing) return;
    const result = commit();
    if (result === "clean" || result === "saved") onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent
        ref={setDialogRef}
        tabIndex={-1}
        hideCloseButton
        className="node-flow-canvas nf-text-editor nodrag nopan nowheel"
        srTitle={t("p1.editText")}
        srDescription={t("p1.textEditorDescription")}
        onEscapeKeyDown={(event) => {
          if (isComposingKey(event) || editor?.view.composing || draft.read().composing)
            event.preventDefault();
        }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          dialogRef.current?.focus({ preventScroll: true });
        }}
      >
        {(["left", "right"] as const).map((side) => (
          <button
            key={side}
            type="button"
            tabIndex={-1}
            className={`nf-text-dismiss-gutter nf-text-dismiss-${side}`}
            aria-label={t("close")}
            onClick={close}
          />
        ))}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="nf-text-back"
          title={t("p1.backToCanvas")}
          aria-label={t("p1.backToCanvas")}
          onClick={close}
        >
          <FlowIcon name="text-back" />
        </Button>
        <div className="nf-text-editor-safe-zone">
          <div className="nf-text-editor-panel">
            <EditorContent
              editor={editor}
              className="nf-text-editor-scroll"
              data-empty={state.text === "" || undefined}
            />
          </div>
        </div>
        {(state.tooLong || rejected || (uncommitted && ui.disabled)) && (
          <p role="alert" className="nf-text-save-error">
            {state.tooLong
              ? t("p1.textTooLong", { count: NODE_FLOW_TEXT_LIMIT })
              : t("saveConflict")}
          </p>
        )}
        <div className="nf-text-formatting" role="toolbar" aria-label={t("p1.textFormatting")}>
          {TEXT_TOOLS.map(([icon, label]) => (
            <Button
              key={icon}
              type="button"
              variant="ghost"
              size="icon"
              className={icon === "text-paragraph" ? "nf-text-format-active" : undefined}
              disabled
              title={t(`p1.format.${label}`)}
              aria-label={t(`p1.format.${label}`)}
            >
              <FlowIcon name={icon} />
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
