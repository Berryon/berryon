import { EditorContent } from "@tiptap/react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type TLShapeId, useEditor, useReadonly, useValue } from "tldraw";
import { handleEmbeddedCanvasWheel } from "@/lib/canvas-embedded-wheel";
import { requestCanvasSave } from "@/lib/canvas-events";
import { isComposingKey } from "@/lib/ime-keyboard";
import type { TLScriptShape } from "@/lib/shapes/script/script-types";
import { getExpandedScriptHeight } from "./script-auto-height";
import { scriptEditorMap } from "./script-editor/script-editor-store";
import "./script-editor/script-editor.css";
import { useScriptEditor } from "./script-editor/use-script-editor";
import { InteractiveZone } from "./shape-container";

interface ScriptShapeComponentProps {
  shape: TLScriptShape;
}

/** Mount ProseMirror/TipTap ONLY when this script card is actively selected (not on every idle card). */
function ActiveScriptEditor({
  shapeId,
  content,
  onUpdate,
}: {
  shapeId: TLShapeId;
  content: string;
  onUpdate: (markdown: string) => void;
}) {
  const tiptapEditor = useScriptEditor({
    content,
    editable: true,
    onUpdate,
  });

  useEffect(() => {
    if (tiptapEditor) {
      scriptEditorMap.set(shapeId, tiptapEditor);
    }
    return () => {
      scriptEditorMap.delete(shapeId);
    };
  }, [tiptapEditor, shapeId]);

  return <EditorContent editor={tiptapEditor} />;
}

export const ScriptShapeComponent = memo(function ScriptShapeComponent({
  shape,
}: ScriptShapeComponentProps) {
  const tldrawEditor = useEditor();
  const isReadonly = useReadonly();
  const { t } = useTranslation("canvas");
  const { w, h, title, content } = shape.props;
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState(title);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const titleButtonRef = useRef<HTMLButtonElement>(null);
  const restoreTitleFocus = useRef(false);
  const previousContentRef = useRef(content);

  const isSelected = useValue(
    "isSelected",
    () => tldrawEditor.getSelectedShapeIds().includes(shape.id),
    [tldrawEditor, shape.id],
  );

  const contentRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (isReadonly) setEditingTitle(false);
  }, [isReadonly]);

  useEffect(() => {
    if (!editingTitle) {
      setTitleValue(title);
    }
  }, [title, editingTitle]);

  useEffect(() => {
    if (editingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    } else if (restoreTitleFocus.current) {
      restoreTitleFocus.current = false;
      titleButtonRef.current?.focus();
    }
  }, [editingTitle]);

  // Keep browser swipe-back/zoom guarded, but only capture wheel while
  // the script is selected and can actually scroll internally.
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      handleEmbeddedCanvasWheel(el, e, { interactive: isSelected });
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [isSelected]);

  const handleContentUpdate = useCallback(
    (markdown: string) => {
      if (isReadonly) return;
      tldrawEditor.updateShape<TLScriptShape>({
        id: shape.id,
        type: shape.type,
        props: { content: markdown },
      });
    },
    [isReadonly, tldrawEditor, shape.id, shape.type],
  );

  const commitTitle = useCallback(() => {
    setEditingTitle(false);
    if (isReadonly) return;
    const trimmed = titleValue.trim();
    if (trimmed !== title) {
      tldrawEditor.updateShape<TLScriptShape>({
        id: shape.id,
        type: shape.type,
        props: { title: trimmed },
      });
      requestCanvasSave();
    }
  }, [isReadonly, shape.id, shape.type, title, titleValue, tldrawEditor]);

  const mountTipTap = isSelected && !isReadonly;

  useEffect(() => {
    if (previousContentRef.current === content || isReadonly) return;
    previousContentRef.current = content;
    const frame = requestAnimationFrame(() => {
      const element = contentRef.current;
      if (!element) return;
      const nextHeight = getExpandedScriptHeight(h, element.clientHeight, element.scrollHeight);
      if (nextHeight === h) return;
      tldrawEditor.updateShape<TLScriptShape>({
        id: shape.id,
        type: shape.type,
        props: { h: nextHeight },
      });
      requestCanvasSave();
    });
    return () => cancelAnimationFrame(frame);
  }, [content, h, isReadonly, shape.id, shape.type, tldrawEditor]);

  const displayTitle = title?.trim() || t("scriptShape.untitled");

  return (
    <div
      style={{
        width: w,
        height: h,
        pointerEvents: "all",
        background: "rgba(20, 20, 24, 0.94)",
        boxShadow: "0 24px 48px -20px rgba(0, 0, 0, 0.75), 0 1px 0 rgba(255,255,255,0.03) inset",
      }}
      className="tl-shape-content flex flex-col overflow-hidden rounded-xl border border-border"
    >
      {/* Scene header — in-card, screenplay style */}
      <div
        data-script-header
        className="shrink-0 border-b border-border/60 px-5 pb-2 pt-3"
        style={{ pointerEvents: "all" }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {editingTitle && !isReadonly ? (
          <input
            ref={titleInputRef}
            type="text"
            aria-label={t("shapeMenu.renameDialog.title")}
            value={titleValue}
            onChange={(e) => setTitleValue(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (isComposingKey(e.nativeEvent)) return;
              if (e.key !== "Enter" && e.key !== "Escape") return;
              e.preventDefault();
              restoreTitleFocus.current = true;
              if (e.key === "Enter") commitTitle();
              else {
                setTitleValue(title);
                setEditingTitle(false);
              }
            }}
            className="w-full border-none bg-transparent p-0 text-[10px] uppercase leading-tight tracking-[0.18em] text-muted-foreground outline-hidden"
          />
        ) : (
          <button
            ref={titleButtonRef}
            type="button"
            disabled={isReadonly}
            className="block w-full truncate text-left text-[10px] uppercase leading-tight tracking-[0.18em] text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
            onDoubleClick={() => setEditingTitle(true)}
            onClick={(event) => {
              if (event.detail === 0) setEditingTitle(true);
            }}
            onKeyDown={(event) => {
              if (!["Enter", " ", "F2"].includes(event.key)) return;
              event.stopPropagation();
              event.preventDefault();
              if (!isComposingKey(event.nativeEvent) && !event.repeat) setEditingTitle(true);
            }}
          >
            {displayTitle}
          </button>
        )}
      </div>

      <InteractiveZone
        enabled={isSelected && !isReadonly}
        className="script-editor min-h-0 flex-1 overflow-hidden"
      >
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: content area only focuses the editor when clicking empty space */}
        <section
          aria-label={displayTitle}
          ref={contentRef}
          data-script-content
          className="h-full overflow-y-auto overscroll-contain px-5 py-4"
          onClick={
            isReadonly
              ? undefined
              : (e) => {
                  // Click on empty area (not on tiptap content) → focus editor at end
                  const activeEditor = scriptEditorMap.get(shape.id);
                  if (isSelected && activeEditor && e.target === e.currentTarget) {
                    activeEditor.commands.focus("end");
                  }
                }
          }
        >
          {mountTipTap ? (
            <ActiveScriptEditor
              shapeId={shape.id}
              content={content}
              onUpdate={handleContentUpdate}
            />
          ) : (
            <div className="ProseMirror whitespace-pre-wrap wrap-break-word">{content}</div>
          )}
        </section>
      </InteractiveZone>
    </div>
  );
});
